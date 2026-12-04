// Run: node src/services/blugate/x/blugate.x.normalize.test.js
//
// X changed the reply layout of /search* and /quotes on 2026-12-04. The fixture
// holds real replies (text, names and urls replaced by placeholders). These tests
// check the converter and then run the app's own parsers on the converted reply.

const assert = require('assert');

process.env.BLUGATE_TWITTER_HOST = 'https://gateway.test/api/gateway/twitter';

// Stub axios so callXApi can be driven end to end without a network.
let nextBody;
const axiosPath = require.resolve('axios');
require.cache[axiosPath] = {
  id: axiosPath,
  filename: axiosPath,
  loaded: true,
  exports: async () => ({ data: JSON.parse(JSON.stringify(nextBody)) }),
};

const fixture = require('./__fixtures__/x-new-layout.json');
const { normalizeXResponse, toLegacyDate } = require('./blugate.x.normalize');
const callXApi = require('./blugate.x.api_client');
const { mapXPost } = require('../../monitoringsocialmedia/x/fetch');
const { searchContent, searchProfiles } = require('../../../modules/search/search.service');

const entriesOf = (data) =>
  (data.result.timeline.instructions || []).flatMap((i) => i.entries || []);
const tweetsOf = (data) =>
  entriesOf(data)
    .map((e) => e.content?.itemContent?.tweet_results?.result)
    .filter(Boolean);
const innerTweet = (r) => (r.tweet ? r.tweet : r);

const auth = { accessKey: 'test-key', clientId: 'TEST-CLIENT' };
const fakeDb = {
  platforms: {
    findMany: async () => [{ slug: 'x' }],
    findFirst: async () => ({ api_key: 'test-key', blugate_client_key: 'TEST-CLIENT' }),
  },
};

async function runTests() {
  console.log('converts the new layout to the old one...');
  const before = JSON.stringify(fixture.search);
  const out = normalizeXResponse(fixture.search);
  assert.notStrictEqual(out, fixture.search);
  assert.strictEqual(JSON.stringify(fixture.search), before, 'input must not be mutated');
  const instr = out.result.timeline.instructions[0];
  assert.strictEqual(instr.type, 'TimelineAddEntries');
  const entries = entriesOf(out);
  assert.ok(entries.every((e) => typeof e.entryId === 'string' && e.entryId.length > 0));
  const cursorEntries = entries.filter((e) => e.entryId.startsWith('cursor-'));
  assert.strictEqual(cursorEntries.length, 2);
  assert.ok(cursorEntries.every((e) => e.content.cursorType));
  assert.ok(out.cursor.top && out.cursor.bottom, 'top-level cursor is kept');
  console.log('✅ ok.');

  console.log('tweet fields land where the parsers read them...');
  const tweets = tweetsOf(out).map(innerTweet);
  assert.strictEqual(tweets.length, 6);
  for (const t of tweets) {
    assert.ok(t.legacy.id_str, 'id_str');
    assert.ok(/^Sample post text \d+$/.test(t.legacy.full_text), 'full_text');
    assert.ok(/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{2} \d{2}:\d{2}:\d{2} \+0000 \d{4}$/.test(t.legacy.created_at), t.legacy.created_at);
    assert.ok(!Number.isNaN(new Date(t.legacy.created_at).getTime()), 'created_at parses');
    assert.strictEqual(typeof t.legacy.favorite_count, 'number');
    assert.strictEqual(typeof t.legacy.reply_count, 'number');
    assert.strictEqual(typeof t.legacy.retweet_count, 'number');
    assert.ok(t.views?.count != null, 'views kept');
    assert.ok(t.core.user_results.result.core.screen_name, 'author handle');
  }
  const withVideo = tweets.find((t) => t.legacy.extended_entities?.media?.some((m) => m.type === 'video'));
  assert.ok(withVideo, 'a video tweet is present');
  const video = withVideo.legacy.extended_entities.media.find((m) => m.type === 'video');
  assert.ok(video.media_url_https, 'video preview image');
  assert.ok(video.video_info.variants.some((v) => /mp4/.test(v.content_type) && v.bitrate > 0), 'mp4 bitrate variant');
  const withImage = tweets.find((t) => t.legacy.extended_entities?.media?.some((m) => m.type === 'photo'));
  assert.ok(withImage && withImage.legacy.extended_entities.media[0].media_url_https, 'photo url');
  const quote = tweets.find((t) => t.quoted_status_result);
  assert.ok(quote?.quoted_status_result?.result?.legacy?.full_text, 'quoted tweet converted');
  const reply = tweets.find((t) => t.legacy.in_reply_to_status_id_str);
  assert.ok(reply?.legacy.in_reply_to_screen_name, 'reply fields');
  assert.ok(tweets.some((t) => Array.isArray(t.legacy.entities.user_mentions)), 'entities.user_mentions');
  assert.ok(tweets.find((t) => t.note_tweet)?.note_tweet?.note_tweet_results?.result?.text, 'note tweet text kept');
  console.log('✅ ok.');

  console.log('toLegacyDate formats like the old created_at...');
  assert.strictEqual(toLegacyDate(Date.UTC(2026, 10, 26, 3, 43, 5)), 'Thu Nov 26 03:43:05 +0000 2026');
  assert.strictEqual(toLegacyDate('not a number'), undefined);
  console.log('✅ ok.');

  console.log('people search entries become user entries...');
  const people = normalizeXResponse(fixture.people);
  const users = entriesOf(people)
    .map((e) => e.content?.itemContent?.user_results?.result)
    .filter(Boolean);
  assert.strictEqual(users.length, 3);
  for (const u of users) {
    assert.strictEqual(typeof u.legacy.followers_count, 'number');
    assert.strictEqual(typeof u.legacy.friends_count, 'number');
    assert.ok(u.legacy.profile_image_url_https);
    assert.strictEqual(typeof u.is_blue_verified, 'boolean');
  }
  console.log('✅ ok.');

  console.log('quotes reply converts too...');
  const quotes = normalizeXResponse(fixture.quotes);
  assert.ok(tweetsOf(quotes).length >= 1);
  assert.ok(tweetsOf(quotes).every((r) => innerTweet(r).legacy.full_text));
  console.log('✅ ok.');

  console.log('old-layout replies pass through untouched...');
  assert.strictEqual(normalizeXResponse(fixture.oldLayoutUserTweets), fixture.oldLayoutUserTweets);
  const commentsLike = { result: { instructions: [{ type: 'TimelineAddEntries', entries: [{ entryId: 'tweet-1', content: { itemContent: {} } }] }] } };
  assert.strictEqual(normalizeXResponse(commentsLike), commentsLike);
  for (const v of [null, undefined, 'text', 5, [], {}, { result: { data: {} } }]) {
    assert.strictEqual(normalizeXResponse(v), v);
  }
  console.log('✅ ok.');

  console.log('does not overwrite fields that already exist...');
  const mixed = JSON.parse(JSON.stringify(fixture.search));
  const first = mixed.result.timeline.instructions[0].entries[0].content.content.tweet_results.result;
  const target = first.tweet || first;
  target.legacy.full_text = 'KEEP ME';
  const kept = tweetsOf(normalizeXResponse(mixed)).map(innerTweet)[0];
  assert.strictEqual(kept.legacy.full_text, 'KEEP ME');
  console.log('✅ ok.');

  console.log('X_NORMALIZE_NEW_LAYOUT=0 switches it off...');
  process.env.X_NORMALIZE_NEW_LAYOUT = '0';
  assert.strictEqual(normalizeXResponse(fixture.search), fixture.search);
  delete process.env.X_NORMALIZE_NEW_LAYOUT;
  console.log('✅ ok.');

  console.log('callXApi returns the old layout for SEARCH and QUOTES...');
  nextBody = fixture.search;
  const viaClient = await callXApi('SEARCH', { query: 'x', type: 'Latest', count: '20' }, auth);
  assert.strictEqual(viaClient.result.timeline.instructions[0].type, 'TimelineAddEntries');
  assert.strictEqual(tweetsOf(viaClient).length, 6);
  nextBody = fixture.quotes;
  const viaQuotes = await callXApi('QUOTES', { pid: '1', count: '20' }, auth);
  assert.ok(tweetsOf(viaQuotes).length >= 1);
  nextBody = fixture.oldLayoutUserTweets;
  const viaOld = await callXApi('USER_TWEETS', { user: '1', count: '5' }, auth);
  assert.deepStrictEqual(viaOld, fixture.oldLayoutUserTweets);
  console.log('✅ ok.');

  console.log('the app\'s own tweet parser reads the converted reply...');
  nextBody = fixture.search;
  const converted = await callXApi('SEARCH', { query: 'x', type: 'Latest', count: '20' }, auth);
  const parsed = tweetsOf(converted).map((raw) => mapXPost(raw, null, null)).filter(Boolean);
  assert.strictEqual(parsed.length, 6);
  for (const p of parsed) {
    assert.ok(p.external_id && p.text, 'id and text');
    assert.ok(p.posted_at instanceof Date && !Number.isNaN(p.posted_at.getTime()), 'posted_at');
    assert.ok(/^@sample_user_\d+$/.test(p.author_handle), p.author_handle);
    assert.strictEqual(typeof p.engagement.likes, 'number');
    assert.ok(p.engagement.views != null && !Number.isNaN(p.engagement.views), 'views');
  }
  assert.ok(parsed.some((p) => p.media_urls.length > 0), 'media urls');
  assert.ok(parsed.some((p) => p.media_type === 'video'), 'video media type');
  // Without the converter the same parser finds no text or date.
  const raw0 = innerTweet(entriesOf(fixture.search)[0].content.content.tweet_results.result);
  const unconverted = mapXPost(raw0, null, null);
  assert.ok(!unconverted || !unconverted.text, 'sanity: unconverted reply has no text');
  console.log('✅ ok.');

  console.log('Global Search (searchContent / searchProfiles) works on the new layout...');
  nextBody = fixture.search;
  const found = await searchContent({ platform: 'x', query: 'police', limit: 20, db: fakeDb });
  assert.strictEqual(found.length, 6);
  for (const t of found) {
    assert.ok(t.id && t.text && t.url && t.author_handle, 'search row');
    assert.ok(t.created_at, 'created_at');
    assert.strictEqual(typeof t.metrics.likes, 'number');
  }
  nextBody = fixture.people;
  const profiles = await searchProfiles({ platform: 'x', query: 'police', limit: 10, db: fakeDb });
  assert.strictEqual(profiles.length, 3);
  assert.ok(profiles.every((p) => p.screen_name && typeof p.followers_count === 'number'));
  console.log('✅ ok.');

  console.log('\nAll X layout normalizer tests passed.');
}

runTests().catch((err) => {
  console.error('❌ FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
