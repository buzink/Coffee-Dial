"use strict";

const commentPath = /^(?:(?:projects\/[^/]+\/databases\/[^/]+\/)?documents\/)?photos\/([^/]+)\/comments\/([^/]+)$/;

/**
 * Resolve a comment from Firebase params or its Firestore event document path.
 * @param {object} event
 * @param {object} rawData
 * @return {?{photoId: string, commentId: string}}
 */
module.exports = function resolveCommentIds(event = {}, rawData = event.data) {
  const {photoId, commentId} = event.params || {};
  if ([photoId, commentId].every((id) =>
    typeof id === "string" && id.length > 0 && !id.includes("/"))) {
    return {photoId, commentId};
  }

  const data = rawData || {};
  const wrapped = event.data && event.data.message;
  const attrs = wrapped && wrapped.attributes;
  const paths = [
    event.subject,
    event.document,
    attrs && attrs["ce-subject"],
    data.value && data.value.name,
    data.oldValue && data.oldValue.name,
    data.name,
    data.ref && data.ref.path,
    data.after && data.after.ref && data.after.ref.path,
    data.before && data.before.ref && data.before.ref.path,
  ];
  for (const path of paths) {
    const match = typeof path === "string" && commentPath.exec(path);
    if (match) return {photoId: match[1], commentId: match[2]};
  }
  return null;
};
