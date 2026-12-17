import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="not-found">
      <p className="eyebrow">404</p>
      <h1>This page slipped away.</h1>
      <p>The page you were looking for is not here.</p>
      <Link href="/" className="btn btn-small">
        Back to today
      </Link>
    </div>
  );
}
