'use strict';

import {Router} from 'express';
import rateLimit from 'express-rate-limit';

import controller from '../controllers/auths.js';

import {getStatus} from '../configs/status.js';

const router = Router();

const loginLimiter = rateLimit({windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: getStatus('rate_limited')});

router.post('/login', loginLimiter, controller.login);
router.post('/logout', controller.logout);
router.get('/', controller.getAuth);

export default router;
