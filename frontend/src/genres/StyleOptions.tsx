import type { Style, StyleGroup } from './families';

/** The options of a menu of styles. A divided family also offers all of it. */
export function StyleOptions({ groups }: { groups: StyleGroup[] }) {
  return groups.map((group) =>
    group.parts.length === 0 ? (
      <Option key={group.value} style={group} />
    ) : (
      <optgroup key={group.value} label={group.name}>
        <Option style={{ ...group, name: `Tout le ${group.name.toLowerCase()}` }} />
        {group.parts.map((part) => (
          <Option key={part.value} style={part} />
        ))}
      </optgroup>
    ),
  );
}

export function Option({ style: { value, name, bands } }: { style: Style }) {
  return (
    <option value={value}>
      {name} ({bands})
    </option>
  );
}
