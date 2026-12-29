import { Link } from 'react-router-dom';
import { Empty, PageHead } from '../ui/components';

export default function NotFound() {
  return (
    <>
      <PageHead title="Page not found" kicker="404" />
      <Empty title="This page is not part of the binder.">
        <Link to="/">Go to the overview</Link>
      </Empty>
    </>
  );
}
