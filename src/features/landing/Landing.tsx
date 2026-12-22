import { useStore } from '@/app/store';
import { Icon } from '@/app/icons';
import { openPicker } from '@/app/files';
import { loadPdf } from '@/app/actions';
import { PaperList } from '@/app/PaperMenu';

export const DEMO_URL = `${import.meta.env.BASE_URL}demo/demo-paper.pdf`;

export function Landing() {
  const loading = useStore((s) => s.loading);
  const hasPapers = useStore((s) => s.papers.length > 0);
  return (
    <main className="landing" aria-labelledby="landing-title">
      <div className="landing-inner">
        <div>
          <h2 id="landing-title">Answer the comments on a paper, one at a time.</h2>
          <p className="lede">
            Open a PDF that co-authors or reviewers commented on. Each comment sits next to the text it points at,
            large and easy to read. Write a reply and a decision for each one, then export them for your co-authors.
          </p>
        </div>

        <div className="drop">
          <Icon name="upload" className="drop-icon" />
          {loading ? (
            <p role="status">{loading}</p>
          ) : (
            <>
              <p>
                <b>Drop a commented PDF here</b>, or a review file (.json) someone exported from PaperNotes after you
                open the same PDF.
              </p>
              <div className="drop-actions">
                <button type="button" className="btn primary" onClick={openPicker}>
                  <Icon name="upload" /> Choose a PDF
                </button>
                <button type="button" className="btn ghost" onClick={() => void loadPdf(DEMO_URL, 'demo-paper.pdf')}>
                  Try the demo paper
                </button>
              </div>
            </>
          )}
        </div>

        {hasPapers && (
          <section className="landing-papers" aria-labelledby="papers-title">
            <h3 id="papers-title">Papers in this browser</h3>
            <PaperList />
          </section>
        )}

        <p className="privacy">
          <Icon name="shield" />
          <span>
            <b>Your papers never leave your browser.</b> PDFs are read on your machine, so work under review stays
            private; only anonymous page-view analytics are collected. Papers and replies are kept in this browser until
            you delete them here; export a review file to move your replies to another one.
          </span>
        </p>

        <div className="landing-how">
          <b>How it works</b>
          <ol>
            <li>Every comment in the PDF gets a number, shown on the page and in the list beside it. Press <kbd>J</kbd> and <kbd>K</kbd> to move between them.</li>
            <li>Write your reply and pick a decision: To do, Won’t do, Discuss, or more. Your replies are saved as you type.</li>
            <li>Export the replies as a web page, a Word document, the PDF with your replies inside, Markdown, a spreadsheet, or a review file.</li>
          </ol>
        </div>
      </div>
    </main>
  );
}
