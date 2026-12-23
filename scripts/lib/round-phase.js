'use strict';
/**
 * Which phase the dg round is in (scripts/dg-round.js), as a pure function.
 *
 * REVIEW FIRST (2026-12-22). Until then any Ready or Claimed ticket meant
 * BUILDING, ahead of every review phase, so one send-back held the whole
 * review queue: on 12-21/22 four reworked tickets waited 14 h for a verdict.
 * Now open review work wins: the round parks the Ready queue (DRAIN), lets the
 * agents already running finish, and reviews. A review is still measured on a
 * quiet machine only.
 *
 * STALLED (2026-12-23): the pickup worker died at 02:20 with two tickets
 * claimed and three Ready, and two rounds called that BUILDING and said
 * nothing. A claim with no agent and no worker behind it is not work: it holds
 * no review back, and the round says so. Asked before BUSY, or an open dev
 * server would hide it.
 *
 * Input: counts, except pickup and busy (truthy = yes).
 *   ready      agent-ok tickets in Ready (what the pickup worker may claim)
 *   claimed, agents, busy, pickup
 *   actionable judged MERGE / CHANGES      unpushed   merges not on origin
 *   conflicted unmeasured, conflicts with staging
 *   unmeasured unmeasured, merges cleanly  unjudged   measured, no verdict
 *   blocked    judged BLOCK                parked     held back by the round
 *   eligible   backlog tickets fill may prepare (parked ones not counted)
 */
const LOW_WATER = 2; // = pickup max_concurrency: refill before a slot goes idle

function decidePhase(q, { maxPending = 4 } = {}) {
  const work = q.actionable || q.unpushed || q.conflicted || q.unmeasured || q.unjudged;
  const building = q.agents || (q.claimed && q.pickup);
  if (work) {
    if (building || q.ready) return 'DRAIN';
    if (q.busy) return 'BUSY';
    if (q.actionable || q.unpushed) return 'ACT';
    if (q.conflicted) return 'RESOLVE';
    if (q.unmeasured) return 'MEASURE';
    return 'JUDGE';
  }
  if (!building && !q.pickup && !q.parked && (q.ready || q.claimed)) return 'STALLED';
  if (q.busy && !building) return 'BUSY';
  const mayFill = q.eligible && q.blocked < maxPending;
  if (q.parked) return mayFill && q.pickup ? 'FILL' : 'RESUME';
  if (mayFill && q.ready < LOW_WATER) return q.pickup ? 'FILL' : 'FILL-NO-PICKUP';
  if (q.ready || building) return 'BUILDING';
  return q.blocked ? 'WAITING' : 'IDLE';
}

module.exports = { decidePhase, LOW_WATER };
