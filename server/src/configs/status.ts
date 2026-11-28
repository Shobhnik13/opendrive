'use strict';

export type Envelope<T = unknown> = {
  code: string;
  error: boolean;
  message: string;
  data?: T;
};

const STATUSES: Record<string, {http: number; message: string}> = {
  success: {http: 200, message: 'Success'},
  generic_fail: {http: 500, message: 'Something went wrong, please try again'},
  input_missing: {http: 400, message: 'Required input is missing'},
  input_invalid: {http: 400, message: 'Input is invalid'},
  authn_fail: {http: 401, message: 'Wrong email or password'},
  authr_fail: {http: 403, message: 'You do not have access to this'},
  key_read_only: {http: 403, message: 'This agent key can only read'},
  key_not_allowed: {http: 403, message: 'Agent keys cannot do this. Sign in to the app instead'},
  password_mismatch: {http: 400, message: 'Current password is wrong'},
  password_weak: {http: 400, message: 'New password must be at least 8 characters'},
  email_invalid: {http: 400, message: 'Enter a valid email address'},
  email_duplicate: {http: 409, message: 'This email is already in use'},
  session_missing: {http: 401, message: 'Please log in'},
  rate_limited: {http: 429, message: 'Too many attempts, try again later'},
  file_missing: {http: 404, message: 'File not found'},
  upload_incomplete: {http: 409, message: 'Upload is not finished yet'},
  file_edit_fail: {http: 409, message: 'File cannot be changed in its current state'},
  url_missing: {http: 404, message: 'URL not found'},
};

export function getStatus(code: string): Envelope {
  let resolved = STATUSES[code] ? code : 'generic_fail';

  return {code: resolved, error: resolved !== 'success', message: STATUSES[resolved].message};
}

export function getHttpStatus(code: string): number {
  return (STATUSES[code] || STATUSES.generic_fail).http;
}
