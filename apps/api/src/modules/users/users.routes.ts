import { avatarUploadSchema, calendarQuerySchema, changePasswordSchema, completeAvatarSchema, createApiTokenSchema, searchQuerySchema, updateMeSchema } from '@nexus/shared';
import { Router } from 'express';
import { actorOf, clientIp, param, parseBody, parseQuery } from '../../lib/http';
import { createApiToken, listApiTokens, revokeApiToken } from '../auth/api-token.service';
import { avatarRedirect, completeAvatarUpload, presignAvatarUpload, removeAvatar } from './avatar.service';
import { listCalendar } from '../board/calendar.service';
import { listMyTasks } from '../board/my-tasks.service';
import { changePassword, loadMe, searchUsers, updateMe } from './users.service';

export const usersRouter = Router();

usersRouter.get('/me', async (req, res) => {
  res.json(await loadMe(actorOf(req).userId));
});

usersRouter.patch('/me', async (req, res) => {
  res.json(await updateMe(actorOf(req), parseBody(updateMeSchema, req)));
});

usersRouter.post('/me/password', async (req, res) => {
  await changePassword(actorOf(req), parseBody(changePasswordSchema, req));
  res.status(204).end();
});

// Session login only: these paths are not in the API token allowlist, so a token cannot mint tokens.
usersRouter.get('/me/api-tokens', async (req, res) => {
  res.json(await listApiTokens(actorOf(req).userId));
});

usersRouter.post('/me/api-tokens', async (req, res) => {
  const input = parseBody(createApiTokenSchema, req);
  res.status(201).json(await createApiToken(actorOf(req), input, clientIp(req)));
});

usersRouter.delete('/me/api-tokens/:id', async (req, res) => {
  await revokeApiToken(actorOf(req), param(req, 'id'), clientIp(req));
  res.status(204).end();
});

usersRouter.post('/me/avatar', async (req, res) => {
  res.status(201).json(await presignAvatarUpload(actorOf(req), parseBody(avatarUploadSchema, req)));
});

usersRouter.post('/me/avatar/complete', async (req, res) => {
  res.json(await completeAvatarUpload(actorOf(req), parseBody(completeAvatarSchema, req).file));
});

usersRouter.delete('/me/avatar', async (req, res) => {
  res.json(await removeAvatar(actorOf(req)));
});

usersRouter.get('/me/tasks', async (req, res) => {
  res.json(await listMyTasks(actorOf(req)));
});

usersRouter.get('/me/calendar', async (req, res) => {
  res.json(await listCalendar(actorOf(req), parseQuery(calendarQuerySchema, req)));
});

usersRouter.get('/users', async (req, res) => {
  const { q } = parseQuery(searchQuerySchema, req);
  res.json(await searchUsers(actorOf(req), q));
});

/**
 * Public on purpose: <img> tags cannot send the Bearer token. The file name is a
 * random 128-bit value and only the user's current avatar resolves (see avatar.service).
 */
export const avatarsRouter = Router();

avatarsRouter.get('/:userId/:file', async (req, res) => {
  const url = await avatarRedirect(param(req, 'userId'), param(req, 'file'));
  // Shorter than the signed URL's 5-minute lifetime so a cached redirect never points at an expired link.
  res.setHeader('Cache-Control', 'private, max-age=240');
  res.redirect(302, url);
});
