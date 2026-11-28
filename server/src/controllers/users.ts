'use strict';

import type {Request, Response} from 'express';

import * as usersService from '../services/users.js';
import {wrap} from '../services/wrapper.js';

async function getUser(req: Request, res: Response) {
  let userParams = {id: parseInt(req.params.user_id), requesterId: req._user!.id};

  let result = await usersService.getUser(userParams);

  return res.json(result);
}

export default {
  getUser: wrap(getUser),
};
