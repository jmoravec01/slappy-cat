// The JSON API: "METHOD /path" -> handler(req, body, url) returning the response object.
import { accountRoutes } from './account.js';
import { shopRoutes } from './shop.js';
import { runRoutes } from './runs.js';
import { boardRoutes } from './boards.js';

export const api = { ...accountRoutes, ...shopRoutes, ...runRoutes, ...boardRoutes };
