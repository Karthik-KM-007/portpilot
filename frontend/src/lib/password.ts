/** The same rule as the server's, so the reason shows before anything is sent. */
export const passwordProblem = (value: string) =>
  value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)
    ? 'Use at least 8 characters, with a letter and a number.'
    : null;
