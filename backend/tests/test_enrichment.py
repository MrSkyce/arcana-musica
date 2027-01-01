from collections.abc import Sequence
from typing import Any

import boto3
import pytest
from boto3.dynamodb.conditions import Attr
from factories import NOON, FakeQueue

from arcana_musica.domain.catalog import Album, Artist, Credit, Match, Relation, Summary
from arcana_musica.domain.enrichment import (
    FRESH_SECONDS,
    Enricher,
    Task,
    TrackName,
    plan,
    without_channel,
)
from arcana_musica.domain.sync import SourceError
from arcana_musica.repositories.catalog import CatalogRepository
from arcana_musica.repositories.matches import (
    AttachmentReader,
    CorrectionRepository,
    MatchRepository,
)
from arcana_musica.repositories.task_queue import SqsTaskQueue, decode, encode


def match(title: str, *artists: str, mbid: str | None = None) -> Match:
    credits = tuple(Credit(artist, artist.title()) for artist in artists)
    return Match(mbid or f"rec-{title}", title, credits, "album", "Album")


class FakeMatcher:
    def __init__(self, *known: Match) -> None:
        self.known = {item.title: item for item in known}
        self.error: str | None = None
        self.searched: list[str] = []

    def match(self, tracks: Sequence[tuple[str, str]]) -> list[Match | None]:
        if self.error:
            raise SourceError(self.error)
        self.searched += [title for _, title in tracks]
        return [self.known.get(title) for _, title in tracks]

    def describe(self, recordings: Sequence[str | None]) -> list[Match | None]:
        by_id = {item.recording_mbid: item for item in self.known.values()}
        return [by_id.get(mbid or "") for mbid in recordings]


class FakeEncyclopedia:
    def __init__(self, *artists: Artist, tracks: Sequence[Match] = ()) -> None:
        self.artists = {artist.mbid: artist for artist in artists}
        self.known = {item.title: item for item in tracks}
        self.errors: dict[str, str] = {}
        self.read: list[str] = []
        self.searched: list[str] = []
        self.names: set[str] | None = None
        """The only names under which a track is found, if given."""

    def match(self, artist: str, title: str) -> Match | None:
        self.searched.append(artist)
        if self.names is not None and artist not in self.names:
            return None
        return self.known.get(title)

    def match_by(self, artist_mbid: str, title: str) -> Match | None:
        found = self.match(artist_mbid, title)
        is_by = found and any(credit.mbid == artist_mbid for credit in found.artists)
        return found if is_by else None

    def artist(self, mbid: str) -> Artist:
        self.read.append(mbid)
        if reason := self.errors.get(mbid):
            raise SourceError(reason)
        return self.artists[mbid]

    def albums(self, _artist_mbid: str) -> list[Album]:
        return [Album("album", "Album", "album", "1991")]


class FakeSummaries:
    def summary(self, _wikidata_id: str) -> Summary | None:
        return Summary("Un groupe.", "https://fr.example", "fr")


class Workshop:
    def __init__(self, table: Any, matcher: FakeMatcher, encyclopedia: FakeEncyclopedia) -> None:
        self.now = NOON
        self.matcher, self.encyclopedia = matcher, encyclopedia
        self.matches, self.catalog = MatchRepository(table), CatalogRepository(table)
        self.corrections, self.attachments = CorrectionRepository(table), AttachmentReader(table)
        self.queue = FakeQueue()
        self.enricher = Enricher(
            matcher,
            encyclopedia,
            FakeSummaries(),
            self.matches,
            self.catalog,
            self.queue,
            lambda: self.now,
        )

    def plan(self, *names: TrackName) -> list[Task]:
        return plan(names, self.attachments.all(), self.catalog.all_known(), self.now)

    def work(self, *tasks: Task) -> list[str]:
        """Runs the tasks and those they create. Returns their order."""
        self.queue.tasks += tasks
        done = []
        while self.queue.tasks:
            task = self.queue.tasks.pop(0)
            self.enricher.run(task)
            done.append(f"{task.kind} {task.mbid}".strip())
        return done


def member(mbid: str) -> Relation:
    return Relation("member", mbid, mbid.title(), solo=True, outgoing=False)


PHARES = Artist("phares", "Les Phares", False, "FR", ("rock",), (member("ada"),), "Q1")
ADA = Artist("ada", "Ada", True, relations=(Relation("member", "phares", "P", False, True),))
MAREE = TrackName("Les Phares", "Marée basse")
RARE = match("Rare", "phares")


@pytest.fixture
def workshop(table: Any) -> Workshop:
    return Workshop(
        table, FakeMatcher(match("Marée basse", "phares")), FakeEncyclopedia(PHARES, ADA)
    )


def test_a_listen_is_linked_then_its_band_and_members_completed(workshop: Workshop) -> None:
    done = workshop.work(*workshop.plan(MAREE))

    assert done == ["tracks", "artist phares", "member ada"]
    assert workshop.attachments.of([MAREE.key])[MAREE.key].match == match("Marée basse", "phares")
    record = workshop.catalog.artists(["phares"])["phares"]
    assert record.artist == PHARES
    assert record.summary == Summary("Un groupe.", "https://fr.example", "fr")
    assert workshop.catalog.albums("phares") == [Album("album", "Album", "album", "1991")]
    assert not workshop.catalog.artists(["ada"])["ada"].complete
    assert workshop.plan(MAREE) == []


def test_an_identified_listen_is_not_searched(workshop: Workshop) -> None:
    named = TrackName("Les Phares", "Autre graphie", "rec-Marée basse")

    workshop.work(*workshop.plan(named))

    assert workshop.matcher.searched == []
    found = workshop.attachments.of([named.key])[named.key].match
    assert found is not None
    assert found.title == "Marée basse"


def test_a_track_unknown_to_the_first_source_is_searched_in_the_second(workshop: Workshop) -> None:
    workshop.encyclopedia.known["Rare"] = match("Rare", "phares")
    rare = TrackName("Les Phares", "Rare")

    workshop.work(*workshop.plan(rare))

    assert workshop.attachments.of([rare.key])[rare.key].match == match("Rare", "phares")


def test_every_credited_artist_is_linked(workshop: Workshop) -> None:
    workshop.matcher.known["Duo"] = match("Duo", "phares", "ada")

    done = workshop.work(*workshop.plan(TrackName("Les Phares & Ada", "Duo")))

    # Ada is also a member of the band: she is not read twice.
    assert done == ["tracks", "artist phares", "artist ada", "member ada"]
    assert workshop.encyclopedia.read == ["phares", "ada"]
    assert workshop.catalog.artists(["ada"])["ada"].complete


def test_an_unknown_track_is_kept_and_searched_again_a_month_later(workshop: Workshop) -> None:
    unknown = TrackName("Inconnu", "Démo")

    workshop.work(*workshop.plan(unknown))

    assert workshop.attachments.unmatched()[unknown.key].match is None
    assert workshop.plan(unknown) == []
    workshop.now += FRESH_SECONDS
    assert workshop.plan(unknown) == [Task("tracks", names=(unknown,))]


def test_spelling_variants_are_searched_once(workshop: Workshop) -> None:
    variants = [MAREE, TrackName("LES PHARES", "maree basse")]

    [task] = workshop.plan(*variants)

    assert len(task.names) == 1


def test_artists_are_read_again_after_a_month_only(workshop: Workshop) -> None:
    workshop.work(*workshop.plan(MAREE))
    workshop.encyclopedia.read.clear()

    workshop.work(Task("artist", mbid="phares"), Task("member", mbid="ada"))
    assert workshop.encyclopedia.read == []

    workshop.work(Task("artist", mbid="phares", force=True))
    assert workshop.encyclopedia.read == ["phares"]

    workshop.now += FRESH_SECONDS
    assert [task.mbid for task in workshop.plan(MAREE)] == ["phares", "ada"]


def test_an_artist_unknown_to_the_source_is_not_asked_every_hour(workshop: Workshop) -> None:
    workshop.encyclopedia.errors["phares"] = "not_found"

    workshop.work(*workshop.plan(MAREE))

    assert workshop.plan(MAREE) == []


def test_a_merged_artist_is_kept_under_both_identifiers(workshop: Workshop) -> None:
    workshop.encyclopedia.artists["old"] = PHARES

    workshop.work(Task("artist", mbid="old"))

    records = workshop.catalog.artists(["old", "phares"])
    assert records["old"].merged_into == "phares"
    assert records["phares"].artist == PHARES


def test_a_temporary_failure_is_raised_and_leaves_nothing_behind(workshop: Workshop) -> None:
    workshop.matcher.error = "unavailable"

    with pytest.raises(SourceError):
        workshop.work(*workshop.plan(MAREE))

    assert workshop.attachments.all() == {}
    assert len(workshop.plan(MAREE)) == 1


def test_a_refused_token_leaves_the_second_source(workshop: Workshop) -> None:
    workshop.matcher.error = "unauthorized"
    workshop.encyclopedia.known["Marée basse"] = match("Marée basse", "phares")

    assert workshop.work(*workshop.plan(MAREE))[:2] == ["tracks", "track"]
    assert workshop.attachments.all()[MAREE.key].match is not None


class SpyTable:
    """Remembers the keys that are written."""

    def __init__(self, table: Any) -> None:
        self._table = table
        self.written: list[tuple[str, str]] = []

    def __getattr__(self, name: str) -> Any:
        return getattr(self._table, name)

    def put_item(self, **arguments: Any) -> Any:
        self.written.append((arguments["Item"]["pk"], arguments["Item"]["sk"]))
        return self._table.put_item(**arguments)

    def _forbidden(self, **_arguments: Any) -> None:
        raise AssertionError("The enrichment only replaces its own items")

    update_item = delete_item = batch_writer = _forbidden


def test_enrichment_never_writes_what_the_user_typed(table: Any) -> None:
    spy = SpyTable(table)
    workshop = Workshop(
        spy, FakeMatcher(match("Marée basse", "ada")), FakeEncyclopedia(PHARES, ADA)
    )
    chosen = match("Marée basse", "phares", mbid="chosen")
    CorrectionRepository(table).save(MAREE, chosen, NOON)
    table.put_item(Item={"pk": "ARTIST#phares", "sk": "USER", "rating": 9})

    workshop.work(
        Task("tracks", names=(MAREE,)),
        Task("track", names=(MAREE,)),
        Task("artist", mbid="phares", force=True),
        Task("member", mbid="ada"),
    )

    assert spy.written
    assert not [key for key in spy.written if key[0] == "CORRECTION" or key[1] == "USER"]
    assert workshop.attachments.all()[MAREE.key].match == chosen
    assert table.get_item(Key={"pk": "ARTIST#phares", "sk": "USER"})["Item"]["rating"] == 9


@pytest.fixture
def queues(table: Any) -> tuple[Any, str]:
    """Same settings as the Enrichment construct, without the delay between attempts."""
    client = boto3.client("sqs", region_name="eu-west-3")
    fifo = {"FifoQueue": "true"}
    failed = client.create_queue(QueueName="failed.fifo", Attributes=fifo)["QueueUrl"]
    arn = client.get_queue_attributes(QueueUrl=failed, AttributeNames=["QueueArn"])
    policy = f'{{"deadLetterTargetArn":"{arn["Attributes"]["QueueArn"]}","maxReceiveCount":3}}'
    settings = fifo | {"RedrivePolicy": policy, "VisibilityTimeout": "0"}
    return client, client.create_queue(QueueName="tasks.fifo", Attributes=settings)["QueueUrl"]


def test_a_failing_task_does_not_block_the_next_ones(queues: tuple[Any, str]) -> None:
    client, url = queues
    queue = SqsTaskQueue(client, url)
    queue.send([Task("artist", mbid="broken"), Task("artist", mbid="phares")])
    attempts = []

    for _ in range(6):
        for message in client.receive_message(QueueUrl=url).get("Messages", []):
            task = decode(message["Body"])
            attempts.append(task.mbid)
            if task.mbid != "broken":
                client.delete_message(QueueUrl=url, ReceiptHandle=message["ReceiptHandle"])

    assert attempts.count("broken") == 3
    assert attempts[-1] == "phares"
    assert queue.is_empty()


def test_the_queue_keeps_tasks_as_they_are(queues: tuple[Any, str]) -> None:
    task = Task("tracks", names=(MAREE, TrackName("É", '"', "rec")))

    assert decode(encode(task)) == task
    queue = SqsTaskQueue(*queues)
    assert queue.is_empty()
    queue.send(Task("artist", mbid=str(i)) for i in range(25))
    assert not queue.is_empty()
    assert queue.size() == 25


def test_plans_the_artists_added_without_any_listen() -> None:
    tasks = plan([], {}, {}, NOON, ["added", "added"])

    assert tasks == [Task("artist", mbid="added")]


@pytest.mark.parametrize(
    ("channel", "artist"),
    [
        ("Les Phares Official", "Les Phares"),
        ("LES PHARES OFFICIAL", "LES PHARES"),
        ("Les Phares Official Channel", "Les Phares"),
        ("Les Phares (Official)", "Les Phares"),
        ("Les Phares - Official", "Les Phares"),
        ("PharesVEVO", "Phares"),
        ("Les Phares", None),
        ("Official", None),
        ("Unofficial", None),
        ("Les Phares Unofficial", None),
        ("Official Phares", None),
    ],
)
def test_the_name_of_a_channel_hides_the_one_of_an_artist(channel: str, artist: str | None) -> None:
    assert without_channel(channel) == artist


def test_a_track_of_an_official_channel_is_found_under_the_name_of_the_band(table: Any) -> None:
    workshop = Workshop(table, FakeMatcher(), FakeEncyclopedia(PHARES, ADA, tracks=[RARE]))
    workshop.encyclopedia.names = {"Les Phares"}
    name = TrackName("Les Phares Official", "Rare")

    workshop.work(*workshop.plan(name))

    assert workshop.encyclopedia.searched == ["Les Phares Official", "Les Phares"]
    # Still under the original name.
    assert workshop.attachments.all()[name.key].match == RARE


def test_a_band_really_named_so_is_not_searched_twice(table: Any) -> None:
    workshop = Workshop(table, FakeMatcher(), FakeEncyclopedia(PHARES, ADA, tracks=[RARE]))

    workshop.work(*workshop.plan(TrackName("Les Phares Official", "Rare")))

    assert workshop.encyclopedia.searched == ["Les Phares Official"]


def test_a_track_not_found_with_older_rules_is_searched_again_once(
    table: Any, workshop: Workshop
) -> None:
    unknown = TrackName("Personne", "Bruit")
    workshop.work(*workshop.plan(unknown))
    assert workshop.plan(unknown) == []
    # As the first version stored it.
    [item] = table.scan(FilterExpression=Attr("type").eq("UNMATCHED"))["Items"]
    del item["rules"]
    table.put_item(Item=item)

    assert workshop.plan(unknown) == [Task("tracks", names=(unknown,))]
    workshop.work(*workshop.plan(unknown))
    assert workshop.plan(unknown) == []


def test_the_tracks_of_a_chosen_band_are_searched_among_its_own(workshop: Workshop) -> None:
    wrong, lost = TrackName("Phares FM", "Rare"), TrackName("Phares FM", "Perdu")
    workshop.encyclopedia.known = {"Rare": RARE}
    homonym = match("Rare", "homonym")
    workshop.matches.save(wrong, homonym, NOON)
    workshop.corrections.save_artist("PHARES  fm", Credit("phares", "Les Phares"), NOON)

    tasks = workshop.plan(wrong, lost)
    # The band is known at once, even for a track that nobody has searched yet.
    attachments = workshop.attachments.all()
    for name in (wrong, lost):
        assert attachments[name.key].artist == Credit("phares", "Les Phares")
        assert not attachments[name.key].is_searched
    assert [(task.kind, task.mbid) for task in tasks] == [
        ("track", "phares"),
        ("track", "phares"),
        ("artist", "phares"),
    ]
    workshop.work(*tasks)

    attachments = workshop.attachments.all()
    assert attachments[wrong.key].match == RARE
    assert attachments[lost.key].match is None
    assert attachments[lost.key].is_searched
    assert workshop.encyclopedia.searched == ["phares", "phares"]
    assert workshop.attachments.of([wrong.key])[wrong.key].match == RARE
    # Not again before a month.
    assert workshop.plan(wrong, lost) == []
    workshop.now += FRESH_SECONDS
    assert Task("track", (lost,), "phares") in workshop.plan(wrong, lost)

    workshop.corrections.forget_artist("Phares FM")
    attachments = workshop.attachments.all()
    assert attachments[wrong.key].match == homonym
    assert lost.key not in attachments


def test_a_band_correction_keeps_what_was_already_right(workshop: Workshop) -> None:
    corrected, right = TrackName("Phares FM", "Corrigé"), TrackName("Phares FM", "Rare")
    chosen = match("Autre", "ada")
    workshop.corrections.save(corrected, chosen, NOON)
    workshop.matches.save(right, RARE, NOON)
    workshop.corrections.save_artist("Phares FM", Credit("phares", "Les Phares"), NOON)

    attachments = workshop.attachments.all()

    assert attachments[corrected.key].match == chosen
    assert attachments[right.key].match == RARE
    assert not [task for task in workshop.plan(corrected, right) if task.kind == "track"]
