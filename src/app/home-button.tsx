export function HomeButton({
  onClick,
  className = 'quiet',
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button type="button" className={className} onClick={onClick}>
      <span aria-hidden="true">← </span>返回首页
    </button>
  );
}
