#!/usr/bin/env python3
"""Auditoria de álbuns legados por GALERIA, usando somente o SQLite canônico.

Consultas não alteram dados. Uma decisão explícita registra evento no histórico
existente, com revisão otimista e fotografia dos SHA-256, sem modificar relações.
"""
from __future__ import annotations

from contextlib import closing
from pathlib import Path
import hashlib
import json
import re

import smart_curadoria as smart

GROUP_KEY = re.compile(r"^[0-9a-f]{24}$")
CURSOR = re.compile(r"^([0-3]):([1-9][0-9]{0,3}):([0-9a-f]{24})$")
STATES = frozenset(("new", "attention", "pending", "audited", "all"))
RISKS = frozenset(("all", "variants", "albums", "large"))
DECISIONS = frozenset(("same_sculpture", "different_sculptures", "needs_more_evidence"))
EXCLUDED = "Geral + 50k"

AGG = """WITH older AS (
    SELECT DISTINCT group_key FROM model_group_members
    WHERE match_reason IN (
      'telegram_album','reviewed_angles','reviewed_split',
      'reviewed_single_original','reviewed_cross_gallery_angles'
    )
), grouped AS (
    SELECT m.group_key,g.studio,MIN(a.original_topic) AS original_topic,
           COUNT(DISTINCT a.original_topic) AS source_topics,
           g.title,g.universe,g.variant,
           g.state,g.revision,
           COUNT(*) photos,COUNT(DISTINCT a.sha256) unique_files,
           COUNT(DISTINCT a.source_album) source_albums,
           COUNT(DISTINCT COALESCE(NULLIF(TRIM(p.variant),''),'∅')) variant_count,
           COUNT(DISTINCT COALESCE(NULLIF(TRIM(p.title),''),'?')) title_count,
           GROUP_CONCAT(DISTINCT m.match_reason) match_reasons,
           MAX(a.message_id) sample_message,
           GROUP_CONCAT(DISTINCT p.variant) variants
    FROM older JOIN model_group_members m USING(group_key)
    JOIN model_groups g USING(group_key)
    JOIN assets a USING(message_id)
    LEFT JOIN name_proposals p USING(message_id)
    WHERE a.original_topic!=?
    GROUP BY m.group_key
), ranked AS (
    SELECT grouped.*,
      EXISTS(SELECT 1 FROM curation_events e
        WHERE e.group_key=grouped.group_key
          AND e.event_type='visual_gallery_audited') AS audited,
      EXISTS(SELECT 1 FROM curation_events e
        WHERE e.group_key=grouped.group_key
          AND e.event_type='visual_gallery_audit_attention') AS attention,
      (SELECT e.detail FROM curation_events e
        WHERE e.group_key=grouped.group_key
          AND e.event_type='visual_gallery_audit_attention'
        ORDER BY e.event_id DESC LIMIT 1) AS attention_detail,
      CASE
        WHEN source_topics>1 OR variant_count>1 OR title_count>1 THEN 0
        WHEN source_albums>1 THEN 1
        WHEN photos>=8 THEN 2
        ELSE 3 END priority
    FROM grouped
)"""

def list_groups(db_path, *, topic="", state="pending", risk="all",
                q="", cursor="", limit=48, previews=0):
    topic = str(topic or "").strip()
    state = str(state or "pending").strip()
    risk = str(risk or "all").strip()
    q = str(q or "").strip()[:120]
    cursor = str(cursor or "").strip()
    if len(topic)>120 or topic.casefold()==EXCLUDED.casefold():
        raise ValueError("Estúdio reservado ou inválido")
    if state not in STATES or risk not in RISKS:
        raise ValueError("Filtro de auditoria inválido")
    try:
        limit = int(limit)
    except (ValueError, TypeError) as exc:
        raise ValueError("Limite inválido") from exc
    if not 1<=limit<=96:
        raise ValueError("Limite fora de 1 a 96")
    try:
        previews = int(previews)
    except (TypeError, ValueError) as exc:
        raise ValueError("Número de vistas inválido") from exc
    if previews not in (0, 1, 4, 6):
        raise ValueError("Vistas permitidas: 0, 1, 4 ou 6")
    offset_key = None
    if cursor:
        m = CURSOR.fullmatch(cursor)
        if m is None:
            raise ValueError("Cursor de auditoria inválido")
        offset_key = (int(m.group(1)),int(m.group(2)),m.group(3))
    filters=[]
    params=[EXCLUDED]
    if topic:
        filters.append("original_topic=?")
        params.append(topic)
    if q:
        filters.append("""(title LIKE ? OR studio LIKE ? OR variant LIKE ?
          OR variants LIKE ? OR CAST(sample_message AS TEXT) LIKE ?)""")
        params.extend(["%"+q+"%"]*5)
    if state=="pending":
        filters.append("audited=0")
    elif state=="new":
        filters.append("audited=0 AND attention=0")
    elif state=="attention":
        filters.append("audited=0 AND attention=1")
    elif state=="audited":
        filters.append("audited=1")
    if risk=="variants":
        filters.append("(variant_count>1 OR title_count>1)")
    elif risk=="albums":
        filters.append("source_albums>1")
    elif risk=="large":
        filters.append("photos>=8")
    criteria = " WHERE "+" AND ".join(filters) if filters else ""
    cursor_clause = ""
    cursor_params=[]
    if offset_key is not None:
        cursor_clause=(
            "(priority>? OR (priority=? AND photos<?) OR "
            "(priority=? AND photos=? AND group_key>?))"
        )
        priority, photos, group_key=offset_key
        cursor_params=[priority,priority,photos,priority,photos,group_key]
    paged_filters = filters+([cursor_clause] if cursor_clause else [])
    paged_where = " WHERE "+" AND ".join(paged_filters) if paged_filters else ""
    with closing(smart.db_open(db_path, readonly=True)) as db:
        db.execute("BEGIN")
        try:
            total=db.execute(AGG+" SELECT COUNT(*) FROM ranked"+criteria,
                             params).fetchone()[0]
            rows=db.execute(
                AGG+" SELECT * FROM ranked"+paged_where+
                " ORDER BY priority ASC,photos DESC,group_key ASC LIMIT ?",
                params+cursor_params+[limit+1]
            ).fetchall()
            items=[dict(r) for r in rows[:limit]]
            # Same single-query sampler as the general model wall (SSOT).
            if previews and items:
                samples=smart.gallery_preview_ids(
                    db,[item["group_key"] for item in items],previews
                )
                for item in items:
                    item["preview_ids"]=samples[item["group_key"]]
        finally:
            db.rollback()
    has_more=len(rows)>limit
    for item in items:
        raw_attention=item.pop("attention_detail",None)
        reasons=set((item.get("match_reasons") or "").split(","))
        item["requires_complete_sha_audit"] = bool(
            reasons.intersection({
                "reviewed_angles","reviewed_split",
                "reviewed_single_original","reviewed_cross_gallery_angles",
            })
        )
        item["reopen_confirmed_required"] = item["state"] == "confirmado"
        try:
            classification=json.loads(raw_attention).get("classification") if raw_attention else None
        except (TypeError,ValueError,AttributeError):
            classification=None
        item["split_eligible"]=bool(
            item["attention"] and not item["audited"] and
            classification=="different_sculptures"
        )
        item["risk_label"] = (
            "Variantes ou nomes divergentes" if item["priority"]==0 else
            "Álbuns diferentes no mesmo grupo" if item["priority"]==1 else
            "Galeria grande: conferir todas as vistas" if item["priority"]==2
            else "Verificar vistas da escultura"
        )
        item["review_state"]="audited" if item["audited"] else (
            "attention" if item["attention"] else "pending"
        )
    next_cursor = ""
    if has_more and items:
        last=items[-1]
        next_cursor=f'{last["priority"]}:{last["photos"]}:{last["group_key"]}'
    return {
        "total":total,"items":items,"next_cursor":next_cursor,
        "has_more":has_more,"limit":limit,"previews":previews,
        "state":state,"risk":risk,
        "topic":topic,"q":q,"source_excluded":EXCLUDED,"read_only":True,
        "notice":"Auditoria de galeria; não implica licença nem aprovação comercial",
    }


def _verify_physical_members(rows, media_root):
    """Verify every complete source SHA-256 inside the allowed media root."""
    if media_root is None:
        raise ValueError("Diretório original necessário para conferência física")
    root=Path(media_root).resolve()
    for row in rows:
        expected=row["sha256"] or ""
        if not re.fullmatch(r"[0-9a-f]{64}",expected):
            raise ValueError("SHA-256 completo ausente no membro")
        photo=(root/row["source_relative"]).resolve()
        if (not photo.is_relative_to(root) or not photo.is_file()
                or photo.stat().st_size>30*1024*1024):
            raise ValueError("Original físico ausente, externo ou acima do limite")
        with photo.open("rb") as handle:
            actual=hashlib.file_digest(handle,"sha256").hexdigest()
        if actual!=expected:
            raise ValueError("SHA-256 físico divergente da fonte")


def _record_review_tx(db, *, group_key, revision, decision, note, stamp,
                      expected_member_ids=None, expected_sha256s=None,
                      batch_id=None, batch_size=None, media_root=None,
                      reopen_confirmed=False):
    """Shared audit decision under a caller-owned write transaction.

    The single-review endpoint preserves its existing API. Batch reviews
    require complete signed-off identity snapshots and commit all or none.
    """
    key=str(group_key or "")
    decision=str(decision or "")
    note=str(note or "").strip()
    if not GROUP_KEY.fullmatch(key):
        raise ValueError("Galeria inválida")
    if decision not in DECISIONS or not 15<=len(note)<=500:
        raise ValueError("Classificação ou justificativa inválida")
    if type(revision) is not int or revision<0:
        raise ValueError("Revisão otimista obrigatória")
    group=db.execute(
        "SELECT studio,title,state,revision FROM model_groups WHERE group_key=?",
        (key,)
    ).fetchone()
    if not group or group["studio"].casefold()==EXCLUDED.casefold():
        raise ValueError("Galeria indisponível")
    if group["revision"]!=revision:
        raise RuntimeError("Conflito de revisão; recarregue a prancha")
    if type(reopen_confirmed) is not bool:
        raise ValueError("Reabertura editorial inválida")
    was_confirmed=group["state"]=="confirmado"
    if was_confirmed and not reopen_confirmed:
        raise ValueError("Galeria confirmada exige reabertura editorial explícita")
    if reopen_confirmed and (not was_confirmed or batch_id is None or media_root is None):
        raise ValueError("Reabertura exige grupo confirmado, remessa completa e fonte física")
    rows=db.execute("""SELECT m.message_id,a.sha256,a.original_topic,a.source_relative,
             m.match_reason,p.title,p.variant,p.evidence_type,p.status
        FROM model_group_members m JOIN assets a USING(message_id)
        LEFT JOIN name_proposals p USING(message_id)
        WHERE m.group_key=? ORDER BY m.message_id""",(key,)).fetchall()
    if not rows or len({r["original_topic"] for r in rows})!=1:
        raise ValueError("Galeria sem origem única")
    singleton=len(rows)==1
    if singleton:
        row=rows[0]
        if (batch_id is None or media_root is None or decision!="same_sculpture"
                or row["match_reason"] not in ("telegram_caption","reviewed_single_original")
                or row["original_topic"]!=group["studio"]
                or not re.fullmatch(r"[0-9a-f]{64}",row["sha256"])):
            raise ValueError("Foto única exige revisão em lote, origem Telegram e prova física")
    if rows[0]["original_topic"].casefold()==EXCLUDED.casefold():
        raise ValueError("Galeria sem origem e membros consistentes")
    member_ids=[r["message_id"] for r in rows]
    hashes=[r["sha256"] for r in rows]
    if expected_member_ids is not None or expected_sha256s is not None:
        if (expected_member_ids != member_ids or expected_sha256s != hashes):
            raise RuntimeError("Fotos alteradas desde a conferência: reabra a prancha")
    reasons={r["match_reason"] for r in rows}
    reviewed_reasons={
        "reviewed_angles","reviewed_split","reviewed_single_original",
        "reviewed_cross_gallery_angles",
    }
    requires_physical_audit=(singleton or reopen_confirmed or bool(reasons & reviewed_reasons))
    if singleton and rows[0]["match_reason"] not in ("telegram_caption","reviewed_single_original"):
        raise ValueError("Foto única não pertence ao fluxo de legenda revisável")
    if not singleton and not reasons.intersection({"telegram_album"}|reviewed_reasons):
        raise ValueError("Grupo não pertence a um fluxo de galeria suportado")
    if requires_physical_audit:
        if batch_id is None or media_root is None:
            raise ValueError("Grupo revisado exige prancha completa, lote e prova SHA-256 física")
        _verify_physical_members(rows,media_root)
    if (not reopen_confirmed and db.execute("""SELECT 1 FROM curation_events
        WHERE group_key=? AND event_type='visual_gallery_audited'""",
        (key,)).fetchone()):
        raise RuntimeError("Galeria já auditada por outra execução")
    updated=db.execute("""UPDATE model_groups
        SET state=CASE WHEN ? THEN 'revisar' ELSE state END,
            revision=revision+1,updated_at=?
        WHERE group_key=? AND revision=?""",
        (int(reopen_confirmed),stamp,key,revision))
    if updated.rowcount!=1:
        raise RuntimeError("Conflito de revisão")
    event_type=(
        "visual_gallery_audited" if decision=="same_sculpture"
        else "visual_gallery_audit_attention"
    )
    audit={
        "schema":"tonart.visual-gallery-audit/1",
        "classification":decision,"group_key":key,
        "studio":group["studio"],"title":group["title"],
        "member_ids":member_ids,
        "sha256s":hashes,
        "notes":note,
        "identity_approved":False,
        "publication_approved":False,
        "reopened_confirmed":reopen_confirmed,
    }
    if batch_id is not None:
        audit["batch_id"]=batch_id
        audit["batch_size"]=batch_size
    audit_payload=json.dumps(audit,ensure_ascii=False,sort_keys=True)
    db.execute("""INSERT INTO curation_events(
        group_key,event_type,detail,occurred_at)
        VALUES(?,?,?,?)""",(key,event_type,audit_payload,stamp))
    if reopen_confirmed:
        db.execute("""INSERT INTO curation_events(
            group_key,event_type,detail,occurred_at)
            VALUES(?,'gallery_reopened_for_editorial_merge',?,?)""",
            (key,audit_payload,stamp))
    return {
        "ok":True,"group_key":key,"decision":decision,
        "event_type":event_type,"revision":revision+1,
        "members":len(rows),"publication_approved":False,
        "group_relations_changed":False,
        "reopened_confirmed":reopen_confirmed,
    }


def record_review(db_path, *, group_key, revision, decision, note):
    """One manually reviewed gallery; same authority as the batch workflow."""
    with closing(smart.db_open(db_path)) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            result=_record_review_tx(
                db,group_key=group_key,revision=revision,
                decision=decision,note=note,stamp=smart.utc()
            )
            db.commit()
            return result
        except BaseException:
            db.rollback()
            raise


def _committed_batch_receipt(db, reviews, batch_id):
    """Reconstruct the exact receipt from canonical audit events only.

    Do not replay a batch whose group has undergone later edits. The read-only
    check makes retries after a lost HTTP response inexpensive and harmless.
    """
    results=[]
    for item in reviews:
        event=db.execute("""
            SELECT event_type,detail FROM curation_events
            WHERE group_key=? AND event_type IN (
              'visual_gallery_audited','visual_gallery_audit_attention'
            ) ORDER BY event_id DESC LIMIT 1
        """,(item["group_key"],)).fetchone()
        if not event:
            return None
        try:
            detail=json.loads(event["detail"])
        except (TypeError,ValueError):
            return None
        if (detail.get("batch_id")!=batch_id or
            detail.get("batch_size")!=len(reviews) or
            detail.get("classification")!=item["decision"] or
            detail.get("notes")!=item["note"].strip() or
            detail.get("member_ids")!=item["member_ids"] or
            detail.get("sha256s")!=item["sha256s"] or
            detail.get("reopened_confirmed",False)!=item.get("reopen_confirmed",False)):
            return None
        rev=db.execute("SELECT revision FROM model_groups WHERE group_key=?",
                       (item["group_key"],)).fetchone()
        if rev is None or rev["revision"]!=item["revision"]+1:
            return None
        results.append({
            "ok":True,"group_key":item["group_key"],
            "decision":item["decision"],"event_type":event["event_type"],
            "revision":rev["revision"],"members":len(item["member_ids"]),
            "publication_approved":False,"group_relations_changed":False,
            "reopened_confirmed":item.get("reopen_confirmed",False),
        })
    return {
        "ok":True,"reviewed":len(results),"results":results,
        "publication_approved":False,"group_relations_changed":False,
        "atomic":True,"batch_id":batch_id,"replayed":True,
    }


def record_reviews_batch(db_path, *, reviews, media_root=None):
    """Commit up to 12 distinct, individually evidenced gallery reviews.

    Every member ID/SHA-256 pair must equal the current SQLite snapshot.
    Fail-closed across the entire batch, including concurrent revisions.
    Do not assume previews alone establish identity; the client must require
    an explicit full-board review before staging each decision.
    """
    if not isinstance(reviews,list) or not 1<=len(reviews)<=12:
        raise ValueError("Remessa deve conter de 1 a 12 galerias revisadas")
    keys=[]
    for item in reviews:
        if not isinstance(item,dict):
            raise ValueError("Cada revisão precisa ser um objeto completo")
        key=item.get("group_key")
        ids=item.get("member_ids")
        hashes=item.get("sha256s")
        if (not isinstance(key,str) or not GROUP_KEY.fullmatch(key)
                or not isinstance(ids,list) or not isinstance(hashes,list)
                or not 1<=len(ids)==len(hashes)<=500
                or any(type(mid) is not int or mid<=0 for mid in ids)
                or ids!=sorted(set(ids))
                or any(not isinstance(h,str) or not h.strip() for h in hashes)):
            raise ValueError("Fotografias da revisão precisam ser identificadas por ID e hash")
        reopen_confirmed=item.get("reopen_confirmed",False)
        if (type(item.get("revision")) is not int or item["revision"]<0 or
            item.get("decision") not in DECISIONS or
            not isinstance(item.get("note"),str) or
            not 15<=len(item["note"].strip())<=500 or
            type(reopen_confirmed) is not bool):
            raise ValueError("Classificação, revisão, reabertura ou justificativa inválida")
        keys.append(key)
    if len(set(keys))!=len(keys):
        raise ValueError("Galeria repetida na remessa")
    normalized=sorted((
        {
            "group_key":item["group_key"],"revision":item["revision"],
            "decision":item["decision"],"note":item["note"].strip(),
            "member_ids":item["member_ids"],"sha256s":item["sha256s"],
            **({"reopen_confirmed":True} if item.get("reopen_confirmed",False) else {}),
        }
        for item in reviews
    ),key=lambda x:x["group_key"])
    batch_id=hashlib.sha256(json.dumps(
        normalized,sort_keys=True,separators=(",",":"),ensure_ascii=False
    ).encode("utf-8")).hexdigest()
    # Fast read-only replay, including the case where the first HTTP
    # response was lost after commit. No SQLite writer lock is required.
    with closing(smart.db_open(db_path,readonly=True)) as db:
        prior=_committed_batch_receipt(db,reviews,batch_id)
        if prior is not None:
            return prior
    # Validate under the writer lock as well: another request could commit
    # this exact batch between the read-only check and BEGIN IMMEDIATE.
    with closing(smart.db_open(db_path)) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            prior=_committed_batch_receipt(db,reviews,batch_id)
            if prior is not None:
                db.rollback()
                return prior
            stamp=smart.utc()
            results=[]
            for item in reviews:
                results.append(_record_review_tx(
                    db,group_key=item["group_key"],
                    revision=item["revision"],
                    decision=item["decision"],
                    note=item["note"],
                    stamp=stamp,
                    expected_member_ids=item["member_ids"],
                    expected_sha256s=item["sha256s"],
                    batch_id=batch_id,batch_size=len(reviews),media_root=media_root,
                    reopen_confirmed=item.get("reopen_confirmed",False),
                ))
            db.commit()
            return {
                "ok":True,"reviewed":len(results),
                "results":results,
                "publication_approved":False,
                "group_relations_changed":False,
                "atomic":True,"batch_id":batch_id,"replayed":False,
            }
        except BaseException:
            db.rollback()
            raise



def split_reviewed_gallery(db_path, *, group_key, revision, message_ids,
                           title="", variant="", note=""):
    """Split only after a human 'different_sculptures' audit of exact members.

    One atomic SQLite transaction moves selected memberships to a fresh,
    provisional gallery and journals a before/after snapshot. No media files,
    proposed names, rights or production records are touched. Both source and
    destination become protected from automatic re-grouping on re-ingestion.
    """
    import hashlib

    key = str(group_key or "")
    if not GROUP_KEY.fullmatch(key):
        raise ValueError("Galeria inválida")
    if type(revision) is not int or revision < 0:
        raise ValueError("Revisão otimista obrigatória")
    if (not isinstance(message_ids, list) or not 1 <= len(message_ids) <= 500
            or any(type(mid) is not int or mid <= 0 or mid > 9007199254740991
                   for mid in message_ids)):
        raise ValueError("Selecione de 1 a 500 mensagens válidas da mesma escultura")
    if len(set(message_ids)) != len(message_ids):
        raise ValueError("IDs repetidos")
    selected = sorted(message_ids)
    title = str(title or "").strip()
    variant = str(variant or "").strip()
    note = str(note or "").strip()
    if len(title) > 120 or len(variant) > 120:
        raise ValueError("Título ou variante muito longo")
    if not 15 <= len(note) <= 500:
        raise ValueError("Justificativa visual deve ter entre 15 e 500 caracteres")
    stamp = smart.utc()
    with closing(smart.db_open(db_path)) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            source = db.execute("""
                SELECT group_key,studio,title,state,revision FROM model_groups
                WHERE group_key=?
            """, (key,)).fetchone()
            if source is None:
                raise ValueError("Galeria de origem não encontrada")
            if source["revision"] != revision:
                raise RuntimeError("Revisão concorrente; recarregue a prancha")
            if source["state"] == "confirmado":
                raise ValueError("Galeria confirmada exige revisão editorial própria")
            members = db.execute("""
                SELECT m.message_id,m.match_reason,a.sha256,a.original_topic,
                       a.source_caption,a.source_album,a.source_relative
                FROM model_group_members m JOIN assets a USING(message_id)
                WHERE m.group_key=? ORDER BY m.message_id
            """, (key,)).fetchall()
            if (len(members) < 2 or
                len({r["original_topic"] for r in members}) != 1 or
                members[0]["original_topic"].casefold() == EXCLUDED.casefold()):
                raise ValueError("Galeria sem origem consistente")
            if any(r["match_reason"] in ("reviewed_angles","reviewed_split")
                   for r in members):
                raise ValueError("Galeria já revisada: requer operação editorial específica")
            current_ids = [r["message_id"] for r in members]
            current_hashes = [r["sha256"] for r in members]
            if (not set(selected) < set(current_ids)
                    or len(selected) >= len(current_ids)):
                raise ValueError("Seleção deve ser subconjunto próprio da galeria")
            sha_selected = {r["sha256"] for r in members
                            if r["message_id"] in selected}
            # Same physical bytes must never be split across distinct models.
            if any(r["sha256"] in sha_selected
                   and r["message_id"] not in selected for r in members):
                raise ValueError("Inclua todas as mensagens com mídia SHA-256 idêntica")
            if not db.execute("""
                SELECT 1 FROM model_group_members
                WHERE group_key=? AND match_reason='telegram_album'
            """, (key,)).fetchone():
                raise ValueError("Origem não é um agrupamento legado por álbum")
            last_audit = db.execute("""
                SELECT event_id,event_type,detail FROM curation_events
                WHERE group_key=? AND event_type IN (
                  'visual_gallery_audited','visual_gallery_audit_attention')
                ORDER BY event_id DESC LIMIT 1
            """, (key,)).fetchone()
            if last_audit is None or last_audit["event_type"] != "visual_gallery_audit_attention":
                raise ValueError("Separação exige auditoria visual prévia com divergência")
            try:
                evidence = json.loads(last_audit["detail"])
            except (ValueError, TypeError) as exc:
                raise ValueError("Registro de auditoria inválido") from exc
            if (evidence.get("classification") != "different_sculptures"
                    or evidence.get("member_ids") != current_ids
                    or evidence.get("sha256s") != current_hashes
                    or evidence.get("title") != source["title"]
                    or evidence.get("studio") != source["studio"]):
                raise RuntimeError("Auditoria desatualizada: revalidar membros e identidades")
            new_key = hashlib.sha256(json.dumps(
                ["tonart.visual-gallery-split/2",key,last_audit["event_id"],selected],
                ensure_ascii=False
            ).encode("utf-8")).hexdigest()[:24]
            if db.execute("SELECT 1 FROM model_groups WHERE group_key=?",
                          (new_key,)).fetchone():
                raise RuntimeError("Separação já registrada; recarregue a galeria")
            proposed_title = title or ("Modelo separado para revisão #" + str(selected[0]))
            db.execute("""
                INSERT INTO model_groups(group_key,studio,title,universe,variant,
                  state,confidence,revision,created_at,updated_at)
                VALUES(?,?,?,?,?,'revisar',0,0,?,?)
            """,(new_key,members[0]["original_topic"],proposed_title,"",variant,stamp,stamp))
            changed = db.execute("""
                UPDATE model_groups SET state='revisar',revision=revision+1,
                    updated_at=? WHERE group_key=? AND revision=?
            """,(stamp,key,revision))
            if changed.rowcount != 1:
                raise RuntimeError("Conflito de revisão")
            for mid in selected:
                change = db.execute("""
                    UPDATE model_group_members SET group_key=?,
                        match_reason='reviewed_split',updated_at=?
                    WHERE message_id=? AND group_key=?
                """,(new_key,stamp,mid,key))
                if change.rowcount != 1:
                    raise RuntimeError("Membro alterado por outra execução")
                url = smart.SOURCE_C + str(mid)
                # Move auto-origin evidence with its exact image; retain the
                # full earlier association in the immutable audit event below.
                db.execute("""
                    UPDATE model_group_evidence SET group_key=?
                    WHERE group_key=? AND source_url=?
                    AND source_type IN ('telegram_album','telegram_caption')
                """,(new_key,key,url))
                db.execute("""
                    INSERT OR IGNORE INTO model_group_evidence
                      (group_key,source_url,source_type,description,recorded_at)
                    VALUES(?,?,'visual_review',?,?)
                """,(new_key,url,"Separado após revisão visual: "+note[:400],stamp))
            # Flag all survivors and moved photos as manually reviewed, so a
            # downloader caption change cannot silently re-merge them.
            for row in members:
                fp = hashlib.sha256(json.dumps([
                    "group-policy-v2",row["sha256"],row["original_topic"],
                    row["source_caption"],row["source_album"],row["source_relative"]
                ],ensure_ascii=False).encode("utf-8")).hexdigest()
                db.execute("""
                    INSERT INTO curation_seen(message_id,fingerprint,outcome,processed_at)
                    VALUES(?,?,'visual_split_review',?)
                    ON CONFLICT(message_id) DO UPDATE SET
                      fingerprint=excluded.fingerprint,
                      outcome=excluded.outcome,processed_at=excluded.processed_at
                """,(row["message_id"],fp,stamp))
            remaining = [mid for mid in current_ids if mid not in set(selected)]
            snapshot = {
                "schema":"tonart.visual-gallery-split/2",
                "source_group":key,"new_group":new_key,
                "audit_event_id":last_audit["event_id"],
                "studio":members[0]["original_topic"],
                "source_title":source["title"],"new_title":proposed_title,
                "new_variant":variant,"before_ids":current_ids,
                "before_sha256s":current_hashes,"moved_ids":selected,
                "remaining_ids":remaining,"notes":note,
                "identity_approved":False,
                "commercial_edition_confirmed":False,
                "publication_approved":False,"originals_preserved":True,
            }
            payload = json.dumps(snapshot,ensure_ascii=False)
            for affected_key,event_type in (
                (key,"visual_gallery_split_source"),
                (new_key,"visual_gallery_split"),
            ):
                db.execute("""
                    INSERT INTO curation_events(group_key,event_type,detail,occurred_at)
                    VALUES(?,?,?,?)
                """,(affected_key,event_type,payload,stamp))
            db.commit()
        except BaseException:
            db.rollback()
            raise
    return {
        "ok":True,"source_group":key,"new_group":new_key,
        "moved_ids":selected,"remaining_ids":remaining,
        "source_revision":revision+1,"new_revision":0,
        "state":"revisar","publication_approved":False,
        "originals_preserved":True,
    }
