/*
 * Contract (turtle-words.ts). Completion offers every sq: term, the common owl, rdfs, xsd and sh terms, and the names
 * of the document's own things. Each word appears once.
 */
import { turtleWords } from './turtle-words';

describe('turtleWords', () => {
  it('words include sq: terms, common terms and subject names', () => {
    const words = turtleWords(['ex:Task']);

    expect(words).toContain('sq:label');
    expect(words).toContain('sq:StateMachine');
    expect(words).toContain('owl:Class');
    expect(words).toContain('xsd:string');
    expect(words).toContain('sh:NodeShape');
    expect(words).toContain('ex:Task');
  });

  it('lists a word once even when a subject repeats a common term', () => {
    const words = turtleWords(['sq:label', 'owl:Class']);

    expect(words.filter((w) => w === 'sq:label')).toHaveLength(1);
    expect(words.filter((w) => w === 'owl:Class')).toHaveLength(1);
  });
});
