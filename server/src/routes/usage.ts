'use strict';

import {Router} from 'express';

import controller from '../controllers/usage.js';

const router = Router();

router.get('/', controller.getUsage);

export default router;
