// A problem with what the user sent or is allowed to do. The message is written for them
// and is safe to show. Any other error is a bug or an outage: it is logged and the user
// sees a generic message.
export class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
