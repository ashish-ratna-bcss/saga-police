// X (twitter241) changed the reply layout of /search, /search-v2, /search-v3 and
// /quotes (provider notice, 2026-12-04). The rest of the app parses the older
// layout (entry.content.itemContent..., tweet.legacy.*), so this module converts
// the new layout back to the old one at the single point where every X reply
// enters the app (blugate.x.api_client.js). Parsers elsewhere stay unchanged.
//
//   old                                        new
//   instruction.type                           instruction.__typename
//   entry.entryId / sortIndex                  entry.entry_id / sort_index
//   entry.content.itemContent                  entry.content.content
//   cursor.cursorType                          cursor.cursor_type
//   tweet.legacy.{full_text,created_at,*_count}  tweet.details / tweet.counts (created_at_ms)
//   tweet.legacy.extended_entities.media       tweet.media_entities[].media_results.result.media_info
//   user.legacy.{followers_count,...}          user.relationship_counts / verification / profile_bio
//
// Replies already in the old layout (user-tweets, comments-v2, user, ...) are
// returned untouched, and old fields are never overwritten. Set
// X_NORMALIZE_NEW_LAYOUT=0 to bypass.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

/** ms epoch -> "Thu Nov 26 03:43:05 +0000 2026" (the format legacy.created_at used). */
const toLegacyDate = (ms) => {
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return undefined;
  return (
    `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCDate())} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000 ${d.getUTCFullYear()}`
  );
};

/** Set obj[key] only when it is missing, so old-layout data always wins. */
const fill = (obj, key, value) => {
  if (obj[key] === undefined && value !== undefined && value !== null) obj[key] = value;
};

const upgradeUser = (user) => {
  if (!isObj(user)) return user;
  const legacy = { ...(isObj(user.legacy) ? user.legacy : {}) };
  fill(legacy, 'followers_count', user.relationship_counts?.followers);
  fill(legacy, 'friends_count', user.relationship_counts?.following);
  fill(legacy, 'verified', user.verification?.verified);
  fill(legacy, 'description', user.profile_bio?.description);
  fill(legacy, 'profile_image_url_https', user.avatar?.image_url);
  fill(legacy, 'screen_name', user.core?.screen_name);
  fill(legacy, 'name', user.core?.name);
  const out = { ...user, legacy };
  fill(out, 'is_blue_verified', user.verification?.is_blue_verified);
  return out;
};

const mediaTypeOf = (info) => {
  const name = String(info?.__typename || '');
  if (/gif/i.test(name)) return 'animated_gif';
  if (/video/i.test(name)) return 'video';
  return 'photo';
};

/** media_entities[] (new) -> extended_entities.media[] (old). */
const upgradeMedia = (mediaEntities) => {
  if (!Array.isArray(mediaEntities)) return [];
  const out = [];
  for (const m of mediaEntities) {
    if (!isObj(m)) continue;
    const info = m.media_results?.result?.media_info;
    const type = mediaTypeOf(info);
    const image = info?.preview_image?.original_img_url || info?.original_img_url || null;
    const item = {
      id_str: m.id_str ?? m.media_results?.result?.media_id,
      type,
      media_url_https: image || undefined,
      url: m.url,
      display_url: m.display_url,
      expanded_url: m.expanded_url,
      indices: m.indices,
    };
    if (type !== 'photo') {
      item.video_info = {
        duration_millis: info?.duration_millis,
        aspect_ratio: info?.aspect_ratio
          ? [info.aspect_ratio.numerator, info.aspect_ratio.denominator]
          : undefined,
        variants: (Array.isArray(info?.variants) ? info.variants : []).map((v) => ({
          bitrate: v.bit_rate ?? v.bitrate,
          content_type: v.content_type,
          url: v.url,
        })),
      };
    }
    out.push(item);
  }
  return out;
};

const isNewTweet = (t) => isObj(t) && (isObj(t.details) || isObj(t.counts));

const upgradeTweet = (result) => {
  if (!isObj(result)) return result;
  // TweetWithVisibilityResults wraps the real tweet under .tweet.
  if (isObj(result.tweet) && !isNewTweet(result)) {
    return { ...result, tweet: upgradeTweet(result.tweet) };
  }
  if (!isNewTweet(result)) return result;

  const d = isObj(result.details) ? result.details : {};
  const c = isObj(result.counts) ? result.counts : {};
  const legacy = { ...(isObj(result.legacy) ? result.legacy : {}) };

  fill(legacy, 'id_str', result.rest_id);
  fill(legacy, 'full_text', d.full_text);
  fill(legacy, 'created_at', d.created_at_ms != null ? toLegacyDate(d.created_at_ms) : undefined);
  fill(legacy, 'display_text_range', d.display_text_range);
  fill(legacy, 'favorite_count', c.favorite_count);
  fill(legacy, 'reply_count', c.reply_count);
  fill(legacy, 'retweet_count', c.retweet_count);
  fill(legacy, 'quote_count', c.quote_count);
  fill(legacy, 'bookmark_count', c.bookmark_count);
  fill(legacy, 'user_id_str', result.core?.user_results?.rest_id ?? result.core?.user_results?.result?.rest_id);
  fill(legacy, 'in_reply_to_status_id_str', result.reply_to_results?.rest_id);
  const replyUser = result.reply_to_user_results?.result;
  fill(legacy, 'in_reply_to_user_id_str', replyUser?.rest_id);
  fill(legacy, 'in_reply_to_screen_name', replyUser?.core?.screen_name);

  const media = upgradeMedia(result.media_entities);
  const entities = { ...(isObj(legacy.entities) ? legacy.entities : {}) };
  fill(entities, 'user_mentions', result.mention_entities);
  fill(entities, 'hashtags', d.hashtag_entities);
  fill(entities, 'symbols', d.cashtag_entities);
  fill(entities, 'urls', result.url_entities);
  if (media.length) fill(entities, 'media', media);
  legacy.entities = entities;
  if (media.length) fill(legacy, 'extended_entities', { media });

  const out = { ...result, legacy };

  const user = result.core?.user_results;
  if (isObj(user?.result)) {
    out.core = { ...result.core, user_results: { ...user, result: upgradeUser(user.result) } };
  }

  const quoted = result.quotedPostResults?.result;
  if (isObj(quoted) && out.quoted_status_result === undefined) {
    out.quoted_status_result = { result: upgradeTweet(quoted) };
    fill(legacy, 'is_quote_status', true);
  }
  return out;
};

const upgradeItemContent = (inner) => {
  const item = { ...inner };
  fill(item, 'itemType', inner.__typename);
  fill(item, 'tweetDisplayType', inner.tweet_display_type);
  if (isObj(inner.tweet_results)) {
    item.tweet_results = { ...inner.tweet_results, result: upgradeTweet(inner.tweet_results.result) };
  }
  for (const key of ['user_results', 'user_result']) {
    if (isObj(inner[key]) && isObj(inner[key].result)) {
      item[key] = { ...inner[key], result: upgradeUser(inner[key].result) };
    }
  }
  return item;
};

const upgradeEntry = (entry) => {
  if (!isObj(entry)) return entry;
  const out = { ...entry };
  fill(out, 'entryId', entry.entry_id);
  fill(out, 'sortIndex', entry.sort_index);
  const c = entry.content;
  if (!isObj(c)) return out;

  if (isObj(c.content) && c.itemContent === undefined) {
    const { content: inner, client_event_info: clientEventInfo, ...rest } = c;
    out.content = {
      ...rest,
      ...(clientEventInfo !== undefined ? { clientEventInfo } : {}),
      entryType: c.entryType ?? c.__typename,
      itemContent: upgradeItemContent(inner),
    };
  } else if (c.cursor_type !== undefined && c.cursorType === undefined) {
    out.content = { ...c, entryType: c.entryType ?? c.__typename, cursorType: c.cursor_type };
  }
  return out;
};

const upgradeInstruction = (instruction) => {
  if (!isObj(instruction)) return instruction;
  const out = { ...instruction };
  fill(out, 'type', instruction.__typename);
  if (Array.isArray(instruction.entries)) out.entries = instruction.entries.map(upgradeEntry);
  if (isObj(instruction.entry)) out.entry = upgradeEntry(instruction.entry);
  return out;
};

const isNewLayoutEntry = (entry) =>
  isObj(entry) && (entry.entry_id !== undefined || (isObj(entry.content) && isObj(entry.content.content)));

const hasNewLayout = (instructions) =>
  Array.isArray(instructions) &&
  instructions.some(
    (i) =>
      isObj(i) &&
      ((Array.isArray(i.entries) && i.entries.some(isNewLayoutEntry)) || isNewLayoutEntry(i.entry))
  );

/**
 * Convert a parsed X reply to the old layout when (and only when) it is in the
 * new one. Returns the same object when there is nothing to convert.
 */
const normalizeXResponse = (data) => {
  if (String(process.env.X_NORMALIZE_NEW_LAYOUT ?? '1').trim() === '0') return data;
  if (!isObj(data)) return data;

  const holders = [
    ['result', 'timeline'],
    ['result'],
    ['timeline'],
  ];
  for (const path of holders) {
    let parent = data;
    for (const key of path) parent = isObj(parent) ? parent[key] : undefined;
    if (!isObj(parent) || !hasNewLayout(parent.instructions)) continue;

    const upgraded = { ...parent, instructions: parent.instructions.map(upgradeInstruction) };
    // Rebuild the path with shallow copies so the original reply is not mutated.
    let result = upgraded;
    for (let i = path.length - 1; i >= 0; i -= 1) {
      let holder = data;
      for (let j = 0; j < i; j += 1) holder = holder[path[j]];
      result = { ...holder, [path[i]]: result };
    }
    return result;
  }
  return data;
};

module.exports = { normalizeXResponse, toLegacyDate };
