'use client';

import { Poster } from '@/components/picture';
import SectionLabel from '@/components/sectionLabel';
import StyleHeader from '@/components/styleHeader';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { Candidate, Match, Title } from '@/server/transfer/rows';
import { useState } from 'react';
import { count } from './earlier';

export type Visibility = 'public' | 'friends' | 'private';

const visibilities: { value: Visibility; name: string; text: string }[] = [
  { value: 'public', name: 'Public', text: 'Anyone who visits.' },
  { value: 'friends', name: 'Friends', text: 'The people you follow.' },
  { value: 'private', name: 'Private', text: 'Only you.' },
];

const named = (title: { title: string; year: number | null; author: string }) =>
  [title.author, title.year].filter(Boolean).join(', ');

export const Numbers = ({ values }: { values: [string, number][] }) => (
  <dl className="flex flex-wrap gap-x-8 gap-y-4">
    {values.map(([label, value]) => (
      <div key={label} className="flex flex-col-reverse">
        <dt className="text-small text-fg-secondary">{label}</dt>
        <dd className="text-h4 font-semibold tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>
);

const Choice = ({ value, id, checked, children }: { value: string; id: string; checked: boolean; children: React.ReactNode }) => (
  <Label
    htmlFor={id}
    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-row px-2 py-1.5 text-body font-normal text-fg hover:bg-overlay ${checked ? 'bg-overlay' : ''}`}
  >
    <RadioGroupItem id={id} value={value} />
    {children}
  </Label>
);

/** A title that isn't certain: the person says which it is, or leaves it out. */
const Unsure = ({
  title,
  candidates,
  chosen,
  onChoose,
  index,
}: {
  title: Title;
  candidates: Candidate[];
  chosen: string;
  onChoose: (candidate: Candidate | null) => void;
  index: number;
}) => (
  <li className="flex flex-col gap-1 border-b border-line-faint py-3 last:border-b-0">
    <p className="px-2 font-medium break-words" id={`unsure-${index}`}>
      {title.title}
      {named(title) && <span className="ml-2 font-normal text-fg-tertiary">{named(title)}</span>}
    </p>
    {candidates.length === 0 ? (
      <p className="px-2 text-small text-fg-secondary">Nothing like it was found. It is left out.</p>
    ) : (
      <RadioGroup
        className="gap-0.5"
        aria-labelledby={`unsure-${index}`}
        value={chosen}
        onValueChange={value => onChoose(candidates.find(c => c.foreignId === value) ?? null)}
      >
        {candidates.map(candidate => (
          <Choice
            key={candidate.foreignId}
            id={`choice-${index}-${candidate.foreignId}`}
            value={candidate.foreignId}
            checked={chosen === candidate.foreignId}
          >
            <Poster entry={candidate} sizes="28px" className="w-7 rounded-tag" />
            <span className="min-w-0">
              <span className="block break-words">{candidate.title}</span>
              <span className="block text-small text-fg-secondary">{named(candidate) || 'No year known'}</span>
            </span>
          </Choice>
        ))}
        <Choice id={`choice-${index}-skip`} value="" checked={chosen === ''}>
          <span className="w-7 shrink-0" />
          <span className="text-fg-secondary">Skip it</span>
        </Choice>
      </RadioGroup>
    )}
  </li>
);

const PAGE = 30;

export const Unsures = ({
  items,
  choices,
  onChoose,
}: {
  items: { title: Title; match: Match }[];
  choices: Map<string, Candidate>;
  onChoose: (key: string, candidate: Candidate | null) => void;
}) => {
  const [shown, setShown] = useState(PAGE);
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <StyleHeader count={items.length}>Not found for certain</StyleHeader>
      <p className="text-small text-fg-secondary">Choose the right one, or leave it out.</p>
      <ul className="flex flex-col">
        {items.slice(0, shown).map(({ title, match }, index) => (
          <Unsure
            key={title.key}
            index={index}
            title={title}
            candidates={match.status === 'notFound' ? match.candidates : []}
            chosen={choices.get(title.key)?.foreignId ?? ''}
            onChoose={candidate => onChoose(title.key, candidate)}
          />
        ))}
      </ul>
      {items.length > shown && (
        <Button variant="outline" size="sm" className="self-start" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, items.length - shown)} more of {count(items.length - shown, 'title')}
        </Button>
      )}
    </section>
  );
};

export const WhoSees = ({ value, onChange }: { value: Visibility; onChange: (value: Visibility) => void }) => (
  <section className="flex flex-col gap-2">
    <SectionLabel id="who-sees">Who sees them</SectionLabel>
    <RadioGroup className="gap-0.5" aria-labelledby="who-sees" value={value} onValueChange={v => onChange(v as Visibility)}>
      {visibilities.map(option => (
        <Choice key={option.value} id={`visibility-${option.value}`} value={option.value} checked={value === option.value}>
          <span className="flex flex-wrap items-baseline gap-x-2">
            {option.name}
            <span className="text-small text-fg-secondary">{option.text}</span>
          </span>
        </Choice>
      ))}
    </RadioGroup>
  </section>
);
