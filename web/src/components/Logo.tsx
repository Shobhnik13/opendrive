export function Logo({ href = '/' }: { href?: string }) {
  return (
    <a href={href} className="logo">
      <span className="logo-mark" />
      opendrive
    </a>
  );
}
