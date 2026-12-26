// A problem with what the user sent. The message is written for them and is safe to show.
// Any other error is a bug or an outage: it is logged and the user sees a generic message.
export class UserError extends Error {}
