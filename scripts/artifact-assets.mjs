// Artifact hosting serves only common web file types, so ship the pose model as base64 text.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

const dir = 'dist-artifact/models';
writeFileSync(`${dir}/pose_landmarker_lite.b64.txt`, readFileSync('public/models/pose_landmarker_lite.task').toString('base64'));
rmSync(`${dir}/pose_landmarker_lite.task`);
console.log('Wrote base64 pose model for the artifact build');
