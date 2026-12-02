import { Tooltip } from '../Tooltip/Tooltip';
import './CommentSummary.css';

export interface CommentSnapshot { label: string; text: string }

export function CommentSummary({ comments, onRemove }: { comments: CommentSnapshot[]; onRemove?: () => void }) {
  const label = comments.length + (comments.length === 1 ? ' comment' : ' comments');
  return <span className="wiz-comment-summary">
    <Tooltip direction="top" hoverable content={
      <ol className="wiz-comment-summary__snapshot" aria-label={label}>
        {comments.map((comment, index) => (
          <li key={index}>
            <dl>
              <dt>Selected object</dt><dd>{comment.label}</dd>
              <dt>Comment</dt><dd>{comment.text}</dd>
            </dl>
          </li>
        ))}
      </ol>
    }>
      <span tabIndex={0} className="wiz-comment-summary__label"><i className="ri-chat-3-line" aria-hidden="true" />{label}</span>
    </Tooltip>
    {onRemove && <button type="button" aria-label={'Remove ' + label} onClick={onRemove}><i className="ri-close-line" aria-hidden="true" /></button>}
  </span>;
}
