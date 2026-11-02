const englishMessages = {
  bugTitleShort: 'Give this bug a short title — at least 3 characters.',
  ideaTitleShort: 'Give your idea a name — at least 3 characters.',
  titleLong: 'Keep the title under 160 characters.',
  descriptionShort: 'Tell us a little more — at least 10 characters.',
  descriptionLong: 'Keep the description under 6,000 characters.',
  detailLong: 'Keep this under 3,000 characters.',
  screenshotLarge: 'Choose a screenshot up to 3 MB.',
};

// Callers pass translated messages; English is the fallback for any missing key.
export function validateFeedbackFields(values, bug, messages = {}) {
  const text = { ...englishMessages, ...messages };
  const errors = {};
  const title = String(values.get('title') || '').trim();
  const description = String(values.get('description') || '').trim();
  if (title.length < 3) errors.title = bug ? text.bugTitleShort : text.ideaTitleShort;
  else if (title.length > 160) errors.title = text.titleLong;
  if (description.length < 10) errors.description = text.descriptionShort;
  else if (description.length > 6000) errors.description = text.descriptionLong;
  for (const name of ['expected_behavior','reproduction_steps','benefit']) {
    if (String(values.get(name) || '').length > 3000) errors[name] = text.detailLong;
  }
  if (values.get('screenshot')?.size > 3 * 1024 * 1024) errors.screenshot = text.screenshotLarge;
  return errors;
}
