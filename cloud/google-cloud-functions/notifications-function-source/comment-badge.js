// A delayed or retried event must never replace a newer badge, or recreate
// a deleted photo. Read the current newest comment inside the transaction.
module.exports = async function syncCommentBadge(db, photoId) {
  const photo = db.collection("photos").doc(photoId);
  await db.runTransaction(async (tx) => {
    const parent = await tx.get(photo);
    if (!parent.exists) return;
    const latest = await tx.get(photo.collection("comments")
        .orderBy("createdAt", "desc").limit(1));
    const comment = latest.empty ? {} : latest.docs[0].data();
    const lastCommentAt = typeof comment.createdAt === "string" ?
      comment.createdAt : null;
    const lastCommentByUid = typeof comment.uid === "string" ?
      comment.uid : null;
    const current = parent.data();
    if (current.lastCommentAt === lastCommentAt &&
        current.lastCommentByUid === lastCommentByUid) return;
    tx.update(photo, {lastCommentAt, lastCommentByUid});
  });
};
