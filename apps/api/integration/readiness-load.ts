// Reuse the proven 180-student/5-proctor runner with final-readiness stages.
process.argv.push('--final-readiness');
await import('./monitoring-load.js');
export {};
