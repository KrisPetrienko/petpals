/* Translated text that may contain <b>…</b>, rendered as React nodes.
   Values put into the text (names, chat messages) come from other people, so it is never inserted as HTML:
   any other markup is shown as plain text. */
export default function RichText({ text }) {
  return (
    <span>
      {String(text ?? '').split(/(<b>.*?<\/b>)/s).map((part, i) => (i % 2 ? <b key={i}>{part.slice(3, -4)}</b> : part))}
    </span>
  );
}
