import { Icon } from './icon';

type Props = {
  action: string;
  find: string;
  label: string;
  placeholder: string;
  /** What is already chosen on the page, so a search keeps it. */
  keep?: Record<string, string>;
};

export function Find({ action, find, label, placeholder, keep = {} }: Props) {
  return (
    <form className="find" action={action}>
      {Object.entries(keep).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <input
        type="search"
        name="find"
        defaultValue={find}
        maxLength={80}
        aria-label={label}
        placeholder={placeholder}
      />
      <button type="submit" aria-label="Find">
        <Icon name="search" size={22} />
      </button>
    </form>
  );
}
