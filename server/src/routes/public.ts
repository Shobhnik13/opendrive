'use strict';

import {Router} from 'express';

import controller from '../controllers/public.js';

const router = Router();

router.get('/:share_id([A-Za-z0-9]+)', controller.getFile);
router.get('/:share_id([A-Za-z0-9]+)/raw', controller.getFileRaw);

export default router;
