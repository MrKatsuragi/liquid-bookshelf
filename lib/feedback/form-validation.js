export function validateFeedbackFields(values, bug) {
  const errors = {};
  const title = String(values.get('title') || '').trim();
  const description = String(values.get('description') || '').trim();
  if (title.length < 3) errors.title = bug ? 'Give this bug a short title — at least 3 characters.' : 'Give your idea a name — at least 3 characters.';
  else if (title.length > 160) errors.title = 'Keep the title under 160 characters.';
  if (description.length < 10) errors.description = 'Tell us a little more — at least 10 characters.';
  else if (description.length > 6000) errors.description = 'Keep the description under 6,000 characters.';
  for (const name of ['expected_behavior','reproduction_steps','benefit']) {
    if (String(values.get(name) || '').length > 3000) errors[name] = 'Keep this under 3,000 characters.';
  }
  if (values.get('screenshot')?.size > 3 * 1024 * 1024) errors.screenshot = 'Choose a screenshot up to 3 MB.';
  return errors;
}
