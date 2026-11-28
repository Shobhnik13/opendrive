'use strict';

import {Router} from 'express';

import controller from '../controllers/apiKeys.js';

const router = Router();

router.post('/', controller.createApiKey);
router.get('/', controller.getApiKeys);
router.put('/:api_key_id([0-9]+)', controller.updateApiKey);

export default router;
