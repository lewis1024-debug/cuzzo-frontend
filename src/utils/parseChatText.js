const closingDelimiters = {
  ')': '(',
  ']': '[',
  '}': '{'
};

const splitTrailingPunctuation = (candidate) => {
  let end = candidate.length;

  while (end > 0 && /[.,!?;:]/.test(candidate[end - 1])) {
    end -= 1;
  }

  while (end > 0 && closingDelimiters[candidate[end - 1]]) {
    const closing = candidate[end - 1];
    const opening = closingDelimiters[closing];
    let depth = 0;

    for (let index = 0; index < end; index += 1) {
      if (candidate[index] === opening) depth += 1;
      if (candidate[index] === closing) depth -= 1;
    }

    if (depth >= 0) break;
    end -= 1;
  }

  return [candidate.slice(0, end), candidate.slice(end)];
};

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
};

const appendTextSegment = (segments, value) => {
  if (!value) return;

  const previous = segments[segments.length - 1];
  if (previous?.type === 'text') {
    previous.value += value;
  } else {
    segments.push({ type: 'text', value });
  }
};

export const parseChatText = (text) => {
  if (typeof text !== 'string' || !text) return [];

  const segments = [];
  const urlPattern = /https?:\/\/[^\s<>"']+/gi;
  let cursor = 0;

  for (const match of text.matchAll(urlPattern)) {
    const start = match.index;
    const [url, punctuation] = splitTrailingPunctuation(match[0]);
    if (!isHttpUrl(url)) continue;

    appendTextSegment(segments, text.slice(cursor, start));
    segments.push({ type: 'link', value: url });
    appendTextSegment(segments, punctuation);
    cursor = start + match[0].length;
  }

  appendTextSegment(segments, text.slice(cursor));

  return segments.length ? segments : [{ type: 'text', value: text }];
};
