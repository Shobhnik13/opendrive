'use strict';

import {Router} from 'express';

import controller from '../controllers/users.js';

const router = Router();

router.get('/:user_id([0-9]+)', controller.getUser);

export default router;
