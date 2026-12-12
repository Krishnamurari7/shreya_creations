import test from "node:test";
import assert from "node:assert/strict";
import { extractBlogFaqs, parseBlogMarkdown } from "../src/lib/blog-markdown.js";

test("FAQ extraction preserves visible question and first-paragraph answers", () => {
  const body = `# Article title
Intro with [a link](https://example.com) and **bold** text.

## Frequently Asked Questions

### Q1. What is included?

The first answer
continues on the next line.

This second paragraph is not part of the answer.

### Q2. How long is it?
Nine months of practical training.

## Next section
### Q3. Should not appear
No.`;
  assert.deepEqual(extractBlogFaqs(body), [
    { question: "What is included?", answer: "The first answer continues on the next line." },
    { question: "How long is it?", answer: "Nine months of practical training." },
  ]);
  assert.ok(parseBlogMarkdown(body).length > 0);
});

test("Hindi FAQ heading, blank lines, and list-only answers keep prior behavior", () => {
  const body = `## अक्सर पूछे जाने वाले प्रश्न
### Q1. पहला सवाल?

पहला जवाब।

### Q2. सूची वाला सवाल?
- सूची उत्तर नहीं है
यह paragraph Q2 का जवाब नहीं है।

### Q3. तीसरा सवाल?

तीसरा जवाब।

## आगे
`;
  assert.deepEqual(extractBlogFaqs(body), [
    { question: "पहला सवाल?", answer: "पहला जवाब।" },
    { question: "तीसरा सवाल?", answer: "तीसरा जवाब।" },
  ]);
  assert.deepEqual(extractBlogFaqs("## Overview\nNo FAQ here."), []);
});
