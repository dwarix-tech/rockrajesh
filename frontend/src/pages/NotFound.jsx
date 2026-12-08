import { Link } from 'react-router-dom';
import { usePageTitle } from '../hooks.js';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <section className="notfound">
      <div className="container center-text">
        <div className="nf-code">404</div>
        <h1>This page has left the stage</h1>
        <p className="muted">The page you are looking for doesn’t exist or has moved.</p>
        <Link to="/" className="btn btn-gold">Back to Home</Link>
      </div>
    </section>
  );
}
