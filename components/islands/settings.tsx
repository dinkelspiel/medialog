'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { useSettings } from '@/app/_components/SettingsContext';
import { capitalizeFirst } from '@/lib/capitalizeFirst';
import { colors } from '@/lib/colors';
import { cn } from '@/lib/utils';
import { Appearance, Theme } from '@/prisma/generated/browser';
import { api } from '@/trpc/react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { Check, SunMoon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ReactNode, useId, useState } from 'react';
import { toast } from 'sonner';
import SectionLabel from '../sectionLabel';
import { sidebarRow } from '../sidebar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';

const modes = { light: 'Light', dark: 'Dark', system: 'System' };

const Settings = () => {
  const settings = useSettings();
  const user = useAuthUser();
  const router = useRouter();
  const id = useId();
  const [theme, setThemeState] = useState(settings.theme);
  const [appearance, setAppearanceState] = useState(settings.appearance);
  const [language, setLanguageState] = useState(
    settings.showMediaMetaIn?.iso_639_2 ?? ''
  );

  const languages = api.settings.getLanguages.useQuery();

  // The page changes at once, by the two things on <html> that decide its colours, and changes back if saving fails.
  const showAppearance = (value: Appearance) => {
    setAppearanceState(value);
    document.documentElement.dataset.mode = value;
  };
  const showTheme = (value: Theme, previous: Theme) => {
    setThemeState(value);
    document.documentElement.classList.replace(
      `theme-${previous}`,
      `theme-${value}`
    );
  };

  const setAppearance = api.settings.setAppearance.useMutation({
    onSuccess: () => router.refresh(),
  });
  const setTheme = api.settings.setTheme.useMutation({
    onSuccess: () => router.refresh(),
  });
  const setShowMediaMetaIn = api.settings.setShowMediaMetaIn.useMutation({
    onSuccess: () => {
      toast.success('Language saved');
      router.refresh();
    },
  });

  return (
    <div className="grid min-h-full max-lg:grid-rows-[auto_1fr] lg:h-full lg:grid-cols-[240px_1fr]">
      <aside className="flex flex-col gap-4 border-line-faint bg-surface-0 p-4 max-lg:border-b lg:border-r lg:p-2">
        <div className="flex items-center gap-2.5 lg:p-2">
          <span className="flex size-8.5 shrink-0 items-center justify-center rounded-full bg-accent-tint font-semibold uppercase text-accent-fg">
            {user?.username[0]}
          </span>
          <div className="min-w-0 pr-10 lg:pr-0">
            <div className="truncate font-medium">{user?.username}</div>
            <div className="truncate text-small text-fg-secondary">
              {user?.email}
            </div>
          </div>
        </div>
        <nav className="flex flex-col max-lg:hidden">
          <SectionLabel className="px-2 pb-1.5">General</SectionLabel>
          <div aria-current="page" className={cn(sidebarRow, 'cursor-default')}>
            <SunMoon /> Appearance
          </div>
        </nav>
      </aside>

      <div className="flex flex-col overflow-y-auto p-4 lg:p-8 lg:pt-6">
        <h2 className="mb-1 text-h4 font-semibold">Appearance</h2>

        <Row
          name="Mode"
          description="System follows your device."
          labelId={`${id}-mode`}
        >
          <RadioGroupPrimitive.Root
            aria-labelledby={`${id}-mode`}
            value={appearance}
            onValueChange={value => {
              const previous = appearance;
              showAppearance(value as Appearance);
              setAppearance.mutate(
                { appearance: value as Appearance },
                {
                  onError: error => {
                    showAppearance(previous);
                    toast.error(error.message);
                  },
                }
              );
            }}
            className="grid w-full grid-cols-3 gap-2.5 sm:w-94"
          >
            {(Object.keys(modes) as Appearance[]).map(mode => (
              <RadioGroupPrimitive.Item
                key={mode}
                value={mode}
                className="group flex flex-col gap-1.5 rounded-field text-left"
              >
                <span className="relative block aspect-4/3 w-full overflow-hidden rounded-field border shadow-raised group-data-[state=checked]:border-action group-data-[state=checked]:ring-1 group-data-[state=checked]:ring-action">
                  {mode === 'system' ? (
                    <>
                      <Miniature mode="light" />
                      <Miniature
                        mode="dark"
                        className="[clip-path:polygon(100%_0,100%_100%,0_100%)]"
                      />
                    </>
                  ) : (
                    <Miniature mode={mode} />
                  )}
                </span>
                <span className="flex items-center gap-1.5 px-0.5 text-small font-medium text-fg-secondary group-data-[state=checked]:text-fg">
                  {modes[mode]}
                  <RadioGroupPrimitive.Indicator>
                    <Check className="size-3.5 text-accent-fg" />
                  </RadioGroupPrimitive.Indicator>
                </span>
              </RadioGroupPrimitive.Item>
            ))}
          </RadioGroupPrimitive.Root>
        </Row>

        <Row
          name="Theme"
          description={capitalizeFirst(theme)}
          labelId={`${id}-theme`}
        >
          <RadioGroupPrimitive.Root
            aria-labelledby={`${id}-theme`}
            value={theme}
            onValueChange={value => {
              const previous = theme;
              showTheme(value as Theme, previous);
              setTheme.mutate(
                { theme: value },
                {
                  onError: error => {
                    showTheme(previous, value as Theme);
                    toast.error(error.message);
                  },
                }
              );
            }}
            className="flex flex-wrap gap-2 sm:w-94"
          >
            {(Object.keys(Theme) as Theme[]).map(name => (
              <RadioGroupPrimitive.Item
                key={name}
                value={name}
                aria-label={capitalizeFirst(name)}
                title={capitalizeFirst(name)}
                className="flex size-7 items-center justify-center rounded-full border border-line-strong hover:border-line-control pointer-coarse:size-9"
                style={{ backgroundColor: colors[name]![500] }}
              >
                <RadioGroupPrimitive.Indicator className="flex size-4 items-center justify-center rounded-full bg-surface-3 shadow-1">
                  <Check className="size-3 text-fg" strokeWidth={3} />
                </RadioGroupPrimitive.Indicator>
              </RadioGroupPrimitive.Item>
            ))}
          </RadioGroupPrimitive.Root>
        </Row>

        <Row
          name="Media language"
          description="Titles and posters, where there is a translation."
          labelId={`${id}-language`}
        >
          <Select
            value={language}
            onValueChange={value => {
              const previous = language;
              setLanguageState(value);
              setShowMediaMetaIn.mutate(
                { iso_639_2: value },
                {
                  onError: error => {
                    setLanguageState(previous);
                    toast.error(error.message);
                  },
                }
              );
            }}
          >
            <SelectTrigger
              aria-labelledby={`${id}-language`}
              className="w-full sm:w-94"
            >
              <SelectValue placeholder="Choose a language">
                {/* Until the list is here, only the saved one has a name. */}
                {languages.data ? undefined : settings.showMediaMetaIn?.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {[...(languages.data ?? [])]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map(({ id, iso_639_2, name }) => (
                  <SelectItem key={id} value={iso_639_2!}>
                    {name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Row>
      </div>
    </div>
  );
};

const Row = ({
  name,
  description,
  labelId,
  children,
}: {
  name: string;
  description: string;
  labelId: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col justify-between gap-x-6 gap-y-3 border-b border-line-faint py-5 last:border-b-0 sm:flex-row">
    <div className="min-w-0">
      <div id={labelId} className="font-medium">
        {name}
      </div>
      <p className="text-small text-pretty text-fg-secondary">{description}</p>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

/** Medialog in the theme you have now, in one mode: the sidebar, a bar and posters. */
const Miniature = ({
  mode,
  className,
}: {
  mode: 'light' | 'dark';
  className?: string;
}) => (
  <span
    data-mode={mode}
    className={cn('absolute inset-0 flex bg-surface-1', className)}
  >
    <span className="flex w-1/4 flex-col gap-1 border-r border-line bg-surface-0 p-1.5">
      <span className="h-1.5 rounded-full bg-accent" />
      <span className="h-1 rounded-full bg-overlay-heavy" />
      <span className="h-1 rounded-full bg-overlay-heavy" />
    </span>
    <span className="flex flex-1 flex-col gap-1.5 p-1.5">
      <span className="h-1.5 w-1/2 rounded-full bg-overlay-heavy" />
      <span className="grid flex-1 grid-cols-3 gap-1">
        {['movie', 'series', 'book', 'book', 'movie', 'series'].map(
          (type, idx) => (
            <span
              key={idx}
              className={cn('rounded-[3px]', {
                'bg-type-movie-solid': type === 'movie',
                'bg-type-series-solid': type === 'series',
                'bg-type-book-solid': type === 'book',
              })}
            />
          )
        )}
      </span>
    </span>
  </span>
);

export default Settings;
