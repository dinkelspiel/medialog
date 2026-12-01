import { json, originOfRequest, withApi } from '@/server/apiV1';

// GET /api/v1/me: who the access token belongs to.
export const GET = (request: Request) =>
  withApi(request, async ({ user }) =>
    json({
      id: user.id,
      username: user.username,
      theme: user.theme,
      ratingStyle: user.ratingStyle,
      url: `${originOfRequest(request)}/@${user.username}`,
    })
  );
