// Builds the whole horse model, part by part, then bakes its paint.
import * as THREE from 'three';
import { BARREL_REST_HEIGHT } from '../constants';
import type { Horse } from '../horse';
import { bakePaint } from '../paint';
import { BoneGroupTag } from '../types';
import { buildBarrel } from './barrel';
import { buildBridle } from './bridle';
import { buildHead } from './head';
import { buildLegs } from './legs';
import { buildMane } from './mane';
import { buildNeck } from './neck';
import { buildSaddle } from './saddle';
import { buildStirrups } from './stirrups';
import { buildTail } from './tail';

export function buildHorseModel(horse: Horse) {
  const body = horse.body;
  body.position.y = BARREL_REST_HEIGHT;
  horse.root.add(body);
  const groupTags = new Map<THREE.Object3D, BoneGroupTag>([[body, { kind: 'body' }]]);
  buildBarrel(body);
  buildLegs(horse, body, groupTags);
  const crest = buildNeck(horse, body, groupTags);
  buildMane(horse, horse.neck, crest, groupTags);
  buildHead(horse, horse.neck, groupTags);
  buildBridle(horse);
  buildTail(horse, body, groupTags);
  buildSaddle(horse, body);
  buildStirrups(horse, body, groupTags);

  bakePaint(horse.root, groupTags);
}
