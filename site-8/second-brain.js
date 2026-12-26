// The second brain from the inside: six screens over one drawing. The words never depend on the drawing.

import { calm, guard, picture } from './stage.js';
import { paging } from './paging.js';

const root = document.documentElement;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const box = $('[data-figure="brain"]');
const screens = $$('.scr');
const paged = () => innerHeight >= 520; // the same limit as in the style sheet

/* What a job is made of. bad: the step that slips, how it slips and how the next one notices. */
const JOBS = {
  question: {
    steps: [
      ['Me', 'I ask something no single note can answer.'],
      ['AI', 'Follows the links across lectures, research, books and projects.'],
      ['AI', 'Shows me where they disagree.'],
      ['Me', 'One answer, with every source a click away.'],
    ],
    end: 'Everything I have read, thinking together.',
    bad: [1, 'Finds nothing on half of the question.', 'It says so, and tells me what to read next.'],
    held: 'A gap is never filled with a guess.',
  },
  firm: {
    steps: [
      ['AI', 'Several agents read at once: strategy, deals, numbers and news.'],
      ['AI', 'One writes the dossier, with a source next to every fact.'],
      ['Code', 'Joins it to what I already knew.'],
      ['Me', 'I walk into the meeting with the right question.'],
    ],
    end: 'From zero to a real conversation, overnight.',
    bad: [1, 'Adds a brilliant fact that nobody can trace.', 'No source, no place on the map. It goes back.'],
  },
  markets: {
    steps: [
      ['Code', 'Collects prices and rates, and checks that they are fresh.'],
      ['Code', 'Measures the risk and runs thousands of scenarios.'],
      ['AI', 'An optimist and a risk officer argue over those numbers.'],
      ['Me', 'I read the report on Sunday night. The decisions are mine.'],
    ],
    end: 'A small research desk that works on Sundays.',
    bad: [0, 'Half the prices are missing.', 'Incomplete data. No report goes out.'],
  },
  lecture: {
    steps: [
      ['Code', 'Turns every recording into text, minute by minute.'],
      ['AI', 'Writes the notes and links them to the rest of the course.'],
      ['Code', 'Looks up every quote in the transcript.'],
      ['AI', 'Makes exam decks, study guides and audio lessons.'],
    ],
    end: 'A whole course I can question the night before.',
    bad: [1, 'Adds a line that sounds right, but nobody said it.', 'The quote is not in the transcript. The note goes back.'],
  },
  night: {
    steps: [
      ['Code', 'Saves a copy of the library before anyone starts.'],
      ['AI', 'Several agents work at once, each in its own area.'],
      ['Code', 'Compares before and after, and audits every change.'],
      ['AI', 'Turns what it finds into a rule for the whole team.'],
    ],
    end: 'I wake up to the work done.',
    bad: [1, 'One of them edits a file that is not its own.', 'The audit sees it, and the file goes back as it was.'],
  },
};

guard('jobs', () => {
  const list = $('[data-steps]');
  const end = $('[data-end]');
  const turn = $('[data-break]');
  const picks = $$('[data-job]');
  const show = (animate = true) => {
    const job = JOBS[picks.find((b) => b.getAttribute('aria-pressed') === 'true').dataset.job];
    const wrong = turn.getAttribute('aria-pressed') === 'true';
    const [at, slip, caught] = job.bad;
    [...list.children].forEach((li, i) => {
      const [who, text] = job.steps[i];
      li.firstElementChild.textContent = who;
      li.lastElementChild.textContent = !wrong ? text : i === at ? slip : i === at + 1 ? caught : text;
      li.className = !wrong ? '' : i === at + 1 ? 'caught' : i > at + 1 ? 'off' : '';
    });
    if (wrong) list.dataset.wrong = at;
    else delete list.dataset.wrong;
    end.textContent = wrong ? job.held || 'The mistake stops there.' : job.end;
    turn.textContent = wrong ? 'Put it right' : 'Now let something go wrong';
    if (animate && !calm.matches) {
      list.classList.remove('new');
      void list.offsetWidth;
      list.classList.add('new');
    }
    box.dispatchEvent(new Event('steps'));
  };
  picks.forEach((b) => b.addEventListener('click', () => { picks.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); show(); }));
  turn.addEventListener('click', () => { turn.setAttribute('aria-pressed', String(turn.getAttribute('aria-pressed') !== 'true')); show(); });
});

guard('areas', () => {
  const all = $$('[data-area]');
  all.forEach((b) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    all.forEach((x) => x.setAttribute('aria-pressed', String(on && x === b)));
  }));
});

// The words stay where they are, whatever the scroll does: they only dissolve and drift a little.
guard('words', () => {
  const words = screens.map((s) => [...s.querySelectorAll('.words, .areas')]);
  let raf = 0;
  const text = () => {
    raf = 0;
    const y = scrollY;
    const free = !paged();
    let best = 0;
    screens.forEach((s, i) => {
      const d = (y - s.offsetTop) / innerHeight;
      const o = free ? 1 : Math.min(1, Math.max(0, 1 - (Math.abs(d) - 0.02) * 2.7));
      const hold = s.firstElementChild;
      for (const w of words[i]) {
        w.style.opacity = free ? '' : o;
        w.style.transform = free || calm.matches || !o ? '' : `translate3d(0, ${(-d * 56).toFixed(2)}px, 0)`;
      }
      hold.classList.toggle('on', o > 0.6);
      if (Math.abs(d) < Math.abs(y - screens[best].offsetTop) / innerHeight) best = i;
    });
    root.dataset.at = best;
    // where the disc of the first screen starts on a phone: the still picture and the living one agree
    const hint = $('[data-hint]');
    let from = hint.offsetHeight;
    for (let el = hint; el && !el.matches('.hold'); el = el.offsetParent) from += el.offsetTop;
    box.style.setProperty('--from', `${from}px`);
  };
  const ask = () => { raf ||= requestAnimationFrame(() => guard('words', text)); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  addEventListener('pageshow', ask);
  document.fonts?.ready.then(ask);
  text();
});

const pages = guard('paging', () => paging('.scr', { slow: { 1: 650 }, when: paged })); // going into the brain deserves more time
guard('brain', () => picture(box, (n) => import(`./figures/brain.js${n ? `?again=${n}` : ''}`), { when: paged }));

import('./line.js').then(({ line }) => line($('.line'), pages && { jump: (i) => (paged() ? pages.slide(i) : false) })).catch((e) => {
  console.warn('line:', e);
  $('.line').classList.remove('mast');
});
