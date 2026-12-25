'use client';

import { Download, Upload } from 'lucide-react';
import { Button } from '../ui/button';
import { Row, Section } from './parts';

const Data = () => (
  <Section title="Your data">
    <Row name="Import" description="Bring what you logged elsewhere.">
      <div className="flex sm:w-94 sm:justify-end">
        <Button asChild variant="outline">
          {/* A whole new page: the window closes with it, also when this is the page under it. */}
          <a href="/import">
            <Upload /> Import a file
          </a>
        </Button>
      </div>
    </Row>
    <Row name="Export" description="Everything you logged, as a file.">
      <div className="flex flex-wrap gap-2 sm:w-94 sm:justify-end">
        {(['json', 'csv'] as const).map(format => (
          <Button key={format} asChild variant="outline">
            <a href={`/api/export?format=${format}`} download>
              <Download /> Download {format.toUpperCase()}
            </a>
          </Button>
        ))}
      </div>
    </Row>
  </Section>
);

export default Data;
