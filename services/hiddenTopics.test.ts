/* Students learn that customers do not all want the same topic, and nothing more: not which
   topics, how many there are, or how customers split over them. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { guideFor } from '../config/dimensionGuide';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('what students are told about customers\' topics', () => {
  it('says customers differ', () => {
    expect(guideFor('TOPIC')?.definition).toContain('Customers do not all want the same topic.');
  });

  it.each([
    'config/dimensionGuide.ts', 'services/tour/tourSteps.ts', 'services/tour/demoScript.ts', 'views/WaitingRoom.tsx',
    'views/JokeMaker.tsx', 'views/QualityControl.tsx', 'components/CustomerFeedbackCard.tsx',
  ])('%s gives away no count, share or demand', path => {
    const src = read(path);
    expect(src).not.toMatch(/TOPIC_SHARES|topicDemand|idealText|idealProfile\.TOPIC/);
    expect(src).not.toMatch(/\b(three|3) (hidden |wanted )?topics|\b(50|30|20) ?% of customers/i);
  });
});
