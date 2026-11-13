import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import dns from 'node:dns/promises';
import { fetchJobPageData } from '../services/parser.services.js';
const id = '3b828a98-6e81-4300-a966-eecd4da37a31';
const url = `https://tenex.ai/careers/open-positions?ashby_jid=${id}`;
const job = { '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Security Engineer', hiringOrganization: { name: 'TENEX.AI' }, description: '<p>Build security tools and investigate threats.</p>', jobLocation: { address: { addressLocality: 'San Francisco', addressRegion: 'CA' } } };
for (const tag of [`<iframe src="https://jobs.ashbyhq.com/tenex/${id}?embed=js"></iframe>`, '<script src="https://jobs.ashbyhq.com/tenex/embed"></script>']) {
  test(`follows the selected Ashby embed: ${tag}`, async t => {
    t.mock.method(dns, 'lookup', async () => [{ address: '93.184.216.34', family: 4 }]);
    const requests = [];
    t.mock.method(axios, 'get', async target => {
      requests.push(target);
      return { status: 200, headers: { 'content-type': 'text/html' }, data: target === url ? `<title>View Open Job Positions</title><nav>Agentic SecOps</nav>${tag}<footer>Customer Love</footer>` : `<script type="application/ld+json">${JSON.stringify(job)}</script>` };
    });
    const result = await fetchJobPageData(url);
    assert.equal(result.success, true);
    assert.equal(result.structured.title, 'Security Engineer');
    assert.equal(result.structured.company, 'TENEX.AI');
    assert.doesNotMatch(result.rawText, /Agentic SecOps|Customer Love/);
    assert.equal(requests.length, 2);
    assert.equal(new URL(requests[1]).pathname, `/tenex/${id}`);
  });
}
for (const src of ['https://jobs.ashbyhq.com/tenex/another-job', 'https://jobs.ashbyhq.com.example.org/tenex/' + id]) {
  test('does not follow mismatched or lookalike embeds: ' + src, async t => {
    t.mock.method(dns, 'lookup', async () => [{ address: '93.184.216.34', family: 4 }]);
    let requests = 0;
    t.mock.method(axios, 'get', async () => { requests++; return { status: 200, headers: {}, data: `<iframe src="${src}"></iframe>` }; });
    assert.equal((await fetchJobPageData(url)).success, false);
    assert.equal(requests, 1);
  });
}
