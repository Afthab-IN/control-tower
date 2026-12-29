import { person } from '../data/people';
import { ROLE_LABEL } from '../domain/permissions';
import type { Comment } from '../domain/types';

export function Thread({ comments }: { comments: Comment[] }) {
  if (comments.length === 0) return <p className="faint">No comments yet.</p>;
  return (
    <ul className="thread">
      {comments.map((c) => (
        <li key={c.id}>
          <span className="who">
            <strong>{person(c.authorId).name}</strong>
            <span className={`role-tag ${c.role}`}>{ROLE_LABEL[c.role]}</span>
            <span>
              {' '}
              · {new Date(c.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
            </span>
          </span>
          <span>{c.body}</span>
        </li>
      ))}
    </ul>
  );
}
