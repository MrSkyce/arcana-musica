import { HeartIcon } from '../ui/icons';

interface Props {
  title: string;
  loved: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export function Heart({ title, loved, disabled, onToggle }: Props) {
  return (
    <button
      type="button"
      className="icon-link heart"
      aria-pressed={loved}
      aria-label={`Adorer « ${title} »`}
      disabled={disabled}
      onClick={onToggle}
    >
      <HeartIcon />
    </button>
  );
}
