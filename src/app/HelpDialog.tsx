import { Modal } from './Modal';

const KEYS: [string[], string][] = [
  [['J', 'or', 'Alt', '+', '↓'], 'Next comment'],
  [['K', 'or', 'Alt', '+', '↑'], 'Previous comment'],
  [['R', 'or', 'Alt', '+', 'R'], 'Reply to the current comment'],
  [['/'], 'Search comments'],
  [['Ctrl', '+', 'F'], 'Find in the PDF'],
  [['+', '/', '−', 'or', 'Ctrl', '+ wheel'], 'Zoom the PDF only'],
  [['0'], 'Fit width'],
  [['Ctrl', '+', '+', '/', 'Ctrl', '+', '−'], 'Browser zoom: scales the whole interface (left untouched on purpose)'],
  [['N'], 'Show or hide the comment numbers on the pages'],
  [['L'], 'Lens on or off'],
  [['[', ']', 'or', 'Alt', '+ wheel'], 'Less or more lens magnification, while the lens is on'],
  [['?'], 'This help'],
  [['Esc'], 'Close a dialog, or leave a reply box'],
];
const WORDS = new Set(['or', '+', '/', '+ wheel']);

export function HelpDialog() {
  return (
    <Modal name="help" title="Help and keyboard shortcuts" className="help">
      <div className="help-body">
        <p>
          Each comment in the PDF has a number on the page and a card in the list. Write a reply and pick a decision in the card;
          replies are saved in this browser as you type. Clicking highlighted text on the page opens its comment too, also with the numbers hidden; click it again to deselect. Export your replies from <b>Export &amp; share</b>.
        </p>
        <h3>Keyboard</h3>
        <table>
          <tbody>
            {KEYS.map(([keys, what]) => (
              <tr key={what}>
                <td>{keys.map((k, i) => (WORDS.has(k) ? <span key={i}> {k} </span> : <kbd key={i}>{k}</kbd>))}</td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">Single-letter keys can be turned off in Settings, for speech input and switch users. Alt combinations always work.</p>
      </div>
    </Modal>
  );
}
