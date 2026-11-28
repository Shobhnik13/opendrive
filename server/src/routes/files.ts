'use strict';

import {Router} from 'express';

import controller from '../controllers/files.js';

const router = Router();

router.post('/', controller.createFile);
router.get('/', controller.getFiles);
router.get('/:file_id([0-9]+)', controller.getFile);
router.put('/:file_id([0-9]+)', controller.updateFile);
router.get('/:file_id([0-9]+)/analytics', controller.getFileAnalytics);

export default router;
