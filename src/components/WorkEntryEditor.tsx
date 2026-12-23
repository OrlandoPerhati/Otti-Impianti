import { AppDialog } from "./AppDialog";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useBusinessDate } from "@/hooks/useBusinessDate";
import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { Alert } from "@/lib/alert";
import { router, useFocusEffect } from "expo-router";
import { goBack } from "@/lib/navigation";
import * as ImagePicker from "expo-image-picker";
import { Card, Field, PrimaryButton, Screen, SecondaryButton } from "./ui";
import { ReportPhoto } from "./ReportPhoto";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { fetchJobSites } from "@/lib/data";
import { errorMessage, TranslatedError } from "@/lib/errorMessages";
import { businessDateISO, displayDateToISO, formatDate } from "@/lib/date";
import {
  emptyForm,
  findEntry,
  getEntry,
  listEntries,
  newEntry,
  saveDraft,
  saveEntry,
  entryHours,
  kindLabel,
  WorkEntry,
  WorkKind,
} from "@/lib/workEntries";
import {
  compareWithSaved,
  draftToStore,
  isLeave,
  isSent,
  isUntouched,
  readyToSave,
  restoreDraft,
} from "@/lib/workEntryDraft";
import { uploadReportPhotos, LocalReportPhoto } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import { fetchReportDetail } from "@/lib/reports";
import { JobSite } from "@/types";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";

export function WorkEntryEditor({
  reportId,
  admin = false,
}: {
  reportId?: string;
  admin?: boolean;
}) {
  const { colors } = useTheme();

  const { user } = useAuth();
  const { language, t } = useLanguage();
  const it = language === "it";
  const today = useBusinessDate();
  const draftKey = `otti-work-entry-${user?.id}`;
  const [opened] = useState(() => {
    let stored: string | null = null;
    try {
      if (!reportId) stored = localStorage.getItem(draftKey);
    } catch {}
    return restoreDraft(stored, today);
  });
  const [entry, setEntry] = useState<WorkEntry>(opened.entry);
  // Changes that are not in the saved report yet.
  const [dirty, setDirty] = useState(opened.unsaved);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [entries, setEntries] = useState<WorkEntry[]>([]);
  const [photos, setPhotos] = useState<LocalReportPhoto[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<
    Array<{ id: string; url: string; path: string }>
  >([]);
  // `discard` offers a way out when the form holds a report that was never saved.
  const [problem, setProblem] = useState({ text: "", discard: false });
  const error = problem.text;
  const setError = (text: string, discard = false) =>
    setProblem({ text, discard });
  const [siteError, setSiteError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [feedback, setFeedback] = useState("");
  const page = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const reduced = useReducedMotion();
  const showTop = () =>
    page.current?.scrollTo({ y: 0, animated: !reduced });
  // Messages are at the top of this long form and its buttons at the end. On a phone,
  // sending without a job site looked as if nothing had happened (23 Dec 2026).
  useEffect(() => {
    if (problem.text) showTop();
  }, [problem]);
  useEffect(() => {
    if (feedback) showTop();
  }, [feedback]);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!reportId);
  const lock = useRef(false);
  const [successOpen, setSuccessOpen] = useState(false);
  useUpdateBlocker(dirty || busy || photos.length > 0);
  const patch = (values: Partial<WorkEntry>) => {
    setDirty(true);
    setEntry((e) => ({ ...e, ...values }));
  };
  function startNew(next: WorkEntry) {
    setEntry(next);
    setDirty(false);
    setPhotos([]);
    setExistingPhotos([]);
    setFeedback("");
    setError("");
  }
  useEffect(() => {
    if (reportId || !user) return;
    try {
      const copy = draftToStore({ entry, unsaved: dirty });
      if (copy) localStorage.setItem(draftKey, copy);
      else localStorage.removeItem(draftKey);
    } catch {}
  }, [entry, dirty, reportId, draftKey, user?.id]);
  const previousDay = useRef(today);
  useEffect(() => {
    if (previousDay.current === today || busy) return;
    previousDay.current = today;
    // A new day: a form nobody filled in, or a report already sent, starts again on it.
    if (!reportId && !photos.length && (isSent(entry) || isUntouched(entry)))
      startNew(newEntry());
  }, [today, busy]);
  // Going back from leave to work brings back the break from before.
  const workBreaks = useRef<Record<string, number>>({});
  // What is on the screen, for answers from the server that arrive later.
  const shown = useRef({ entry, unsaved: dirty, photosWaiting: false });
  shown.current = { entry, unsaved: dirty, photosWaiting: photos.length > 0 };
  function showSaved(saved: WorkEntry | null) {
    const now = shown.current;
    const next = compareWithSaved(
      now,
      now.photosWaiting,
      saved,
      businessDateISO(),
    );
    setEntry(next.entry);
    setDirty(next.unsaved);
    if (next.entry.id !== now.entry.id) setExistingPhotos([]);
    if (next.entry.revision !== now.entry.revision) setFeedback("");
    if (next.problem === "sent")
      setError(
        it
          ? "Questo report è già stato inviato da un’altra pagina o da un altro telefono. Le modifiche fatte qui non sono state inviate."
          : "This report was already submitted from another page or phone. The changes made here were not sent.",
      );
    if (next.problem === "deleted")
      setError(
        next.unsaved
          ? it
            ? "Il report salvato è stato eliminato. Quello che hai scritto è ancora qui: puoi inviarlo come nuovo report."
            : "The saved report was deleted. What you wrote is still here: you can send it as a new report."
          : it
            ? "Il report salvato è stato eliminato. Qui sotto ne trovi uno nuovo."
            : "The saved report was deleted. Below is a new one.",
        next.unsaved,
      );
  }
  // A saved report can be sent, sent back or deleted from another page or phone.
  useFocusEffect(
    useCallback(() => {
      const asked = shown.current.entry;
      if (reportId || !asked.revision || !user) return;
      let alive = true;
      findEntry(asked.id, user.id)
        .then((saved) => {
          const now = shown.current.entry;
          // Skip an answer older than what was saved from here in the meantime.
          if (
            alive &&
            !lock.current &&
            now.id === asked.id &&
            now.revision === asked.revision
          )
            showSaved(saved);
        })
        .catch(() => {}); // No signal: keep what is on the screen.
      return () => {
        alive = false;
      };
    }, [reportId, user?.id, it]),
  );
  const refreshSites = useCallback(async () => {
    try {
      setSites(await fetchJobSites());
      setSiteError("");
    } catch (e) {
      setSiteError(
        errorMessage(e, t, it ? "Impossibile caricare i cantieri." : "Could not load job sites."),
      );
    }
  }, [it, t]);
  useEffect(() => {
    void refreshSites();
  }, [refreshSites]);
  useEffect(() => {
    let alive = true;
    if (!reportId) {
      setLoaded(true);
      return;
    }
    setLoaded(false);
    void openReport(reportId, () => alive);
    return () => {
      alive = false;
    };
  }, [reportId]);
  async function openReport(id: string, isCurrent: () => boolean) {
    try {
      const [e, d] = await Promise.all([getEntry(id), fetchReportDetail(id)]);
      if (!isCurrent()) return;
      setEntry(e);
      setDirty(false);
      setExistingPhotos(d.photos);
      setError("");
      setLoaded(true);
    } catch (e) {
      if (isCurrent())
        setError(
          errorMessage(e, t, it ? "Impossibile caricare il report." : "Could not load the report."),
        );
    }
  }
  async function reloadSaved() {
    if (lock.current || !user) return;
    lock.current = true;
    setBusy(true);
    try {
      if (reportId) return await openReport(reportId, () => true);
      const saved = await findEntry(entry.id, user.id);
      if (!saved) return showSaved(null);
      // Photos cannot be added to a report that was already sent.
      if (isSent(saved)) setPhotos([]);
      setEntry(isSent(saved) && saved.work_date !== today ? newEntry() : saved);
      setDirty(false);
      setFeedback("");
      setError("");
    } catch (e) {
      setError(
        errorMessage(e, t, it ? "Impossibile ricaricare il report." : "Could not reload the report."),
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function confirmDiscard() {
    Alert.alert(
      it ? "Scartare questo report?" : "Discard this report?",
      it
        ? "Il testo e le foto non salvati andranno persi."
        : "Unsaved text and photos will be lost.",
      [
        { text: it ? "Annulla" : "Cancel", style: "cancel" },
        {
          text: it ? "Scarta" : "Discard",
          style: "destructive",
          onPress: () => startNew(newEntry()),
        },
      ],
    );
  }
  const day = displayDateToISO(entry.work_date);
  const dayRequest = useRef(0);
  const refreshDay = useCallback(async () => {
    if (!user || !day) return;
    const request = ++dayRequest.current;
    try {
      const list = await listEntries(entry.worker_id || user.id, day);
      // The date can change while the list loads: keep only the last day asked for.
      if (request !== dayRequest.current) return;
      setEntries(list);
      setHistoryError("");
    } catch (e) {
      if (request !== dayRequest.current) return;
      setHistoryError(
        errorMessage(
          e,
          t,
          it ? "Impossibile caricare le attività del giorno." : "Could not load the day's entries.",
        ),
      );
    }
  }, [user?.id, entry.worker_id, day, it, t]);
  useFocusEffect(
    useCallback(() => {
      void refreshDay();
    }, [refreshDay]),
  );
  async function pick(camera: boolean) {
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted)
          throw new TranslatedError(
            it ? "Consenti l’accesso alla fotocamera." : "Allow camera access.",
          );
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            quality: 0.8,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 0.8,
            allowsMultipleSelection: true,
            selectionLimit: 10,
          });
      if (!result.canceled)
        setPhotos((old) => [
          ...old,
          ...result.assets.map((a) => ({
            uri: a.uri,
            mimeType: a.mimeType,
            fileName: a.fileName,
            phase: "after" as const,
          })),
        ]);
    } catch (e) {
      setError(errorMessage(e, t, it ? "Impossibile aggiungere la foto." : "Could not add the photo."));
    }
  }
  async function save(submit: boolean, approve = false) {
    if (lock.current || !user) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const ready = readyToSave(entry);
      if (!ready)
        throw new TranslatedError(
          it
            ? "Controlla data, orari e pausa."
            : "Check date, hours and break.",
        );
      // Persist the entry before uploading; retries retain this ID and only failed photos.
      let saved = await saveDraft(ready, user.id);
      setEntry(saved);
      setDirty(false);
      const failures = await uploadReportPhotos({
        reportId: saved.id,
        workerId: saved.worker_id || user.id,
        photos,
      });
      setPhotos(failures.map((f) => f.photo));
      saved = await getEntry(saved.id);
      setEntry(saved);
      if (failures.length)
        throw new TranslatedError(
          (it
            ? "Report salvato. Riprova le foto mancanti prima di inviare. "
            : "Report saved. Retry the remaining photos before submitting. ") +
            errorMessage(failures[0].error, t, t("errors.photoUpload")),
        );
      if (submit && !admin) {
        saved = await saveEntry(saved, true);
        setEntry(saved);
      }
      if (approve) {
        const { error } = await supabase.rpc("approve_daily_report", {
          p_report_id: saved.id,
        });
        if (error) throw error;
        saved = await getEntry(saved.id);
        setEntry(saved);
      }
      setFeedback(
        it
          ? submit
            ? "Report inviato correttamente."
            : "Modifiche salvate."
          : submit
            ? "Report submitted successfully."
            : "Changes saved.",
      );
      if (submit || approve) setSuccessOpen(true);
      // Everything is saved: losing the signal here must not look like a failed save.
      try {
        setExistingPhotos((await fetchReportDetail(saved.id)).photos);
      } catch {}
      await refreshDay();
    } catch (e) {
      setError(errorMessage(e, t, it ? "Impossibile salvare." : "Could not save."));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  useFocusEffect(
    useCallback(() => {
      if (!reportId && entry.revision > 0) {
        let alive = true;
        fetchReportDetail(entry.id)
          .then((d) => {
            if (alive) setExistingPhotos(d.photos);
          })
          .catch(() => {});
        return () => {
          alive = false;
        };
      }
    }, [reportId, entry.id, entry.revision]),
  );
  const editable =
    admin || entry.status === "draft" || entry.status === "rejected";
  const abs = isLeave(entry.work_kind);
  return (
    <Screen>
      <ScrollView
        ref={page}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 14, paddingBottom: 36 }}
      >
        <Text style={{ fontSize: 26, fontWeight: "900", color: colors.text }}>
          {admin
            ? it
              ? "Modifica report"
              : "Edit report"
            : it
              ? "La mia giornata"
              : "My workday"}
        </Text>
        {reportId ? (
          <SecondaryButton
            label={it ? "‹ Indietro" : "‹ Back"}
            onPress={() =>
              goBack(
                admin
                  ? `/(admin)/report/${reportId}`
                  : `/(worker)/report-detail/${reportId}`,
              )
            }
          />
        ) : null}
        {error ? (
          <Card style={{ gap: 10 }}>
            <Text selectable style={{ color: colors.red }}>
              {error}
            </Text>
            {reportId || entry.revision ? (
              <SecondaryButton
                label={
                  it
                    ? "Ricarica versione salvata (scarta modifiche)"
                    : "Reload saved version (discard edits)"
                }
                onPress={reloadSaved}
              />
            ) : problem.discard ? (
              <SecondaryButton
                label={it ? "Scarta e ricomincia" : "Discard and start over"}
                onPress={confirmDiscard}
              />
            ) : null}
          </Card>
        ) : null}
        {feedback ? (
          <Card>
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: colors.green }}
            >
              {feedback}
            </Text>
          </Card>
        ) : null}
        {!loaded ? (
          <Text>{it ? "Caricamento…" : "Loading…"}</Text>
        ) : (
          <>
            <View
              pointerEvents={busy ? "none" : "auto"}
              style={{ gap: 14, opacity: busy ? 0.65 : 1 }}
            >
              <Card style={{ gap: 12 }}>
                <Field
                  label={it ? "Data (GG.MM.AAAA)" : "Date (DD.MM.YYYY)"}
                  value={entry.work_date.split("-").reverse().join(".")}
                  editable={editable}
                  onChangeText={(v) =>
                    patch({
                      work_date: /^\d{4}-\d{2}-\d{2}$/.test(v)
                        ? v
                        : v.split(".").reverse().join("-"),
                    })
                  }
                />
                {!reportId && editable && day && day !== today ? (
                  <View
                    style={{
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: colors.orangeSoft,
                    }}
                  >
                    <Text style={{ color: colors.orange, fontWeight: "700" }}>
                      {it
                        ? `Attenzione: questo report è per il ${formatDate(day)}, non per oggi.`
                        : `Please note: this report is for ${formatDate(day)}, not for today.`}
                    </Text>
                    {!entry.revision ? (
                      <SecondaryButton
                        label={it ? "Usa la data di oggi" : "Use today’s date"}
                        onPress={() => patch({ work_date: today })}
                      />
                    ) : null}
                  </View>
                ) : null}
                <Text>
                  {it ? "Totale giornata" : "Daily total"}:{" "}
                  {entries
                    .filter(
                      (e) =>
                        !["permesso", "ferie", "malattia"].includes(
                          e.work_kind,
                        ),
                    )
                    .reduce((n, e) => n + entryHours(e), 0)
                    .toFixed(2)}{" "}
                  h · {it ? "Assenze" : "Leave"}:{" "}
                  {entries
                    .filter((e) =>
                      ["permesso", "ferie", "malattia"].includes(e.work_kind),
                    )
                    .reduce((n, e) => n + entryHours(e), 0)
                    .toFixed(2)}{" "}
                  h
                </Text>
                {historyError ? (
                  <>
                    <Text style={{ color: colors.red }}>{historyError}</Text>
                    <SecondaryButton
                      label={it ? "Riprova giornata" : "Retry day"}
                      onPress={refreshDay}
                    />
                  </>
                ) : null}
                {entries.map((e) => (
                  <Pressable
                    key={e.id}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push(
                        (admin
                          ? `/(admin)/report/${e.id}`
                          : `/(worker)/report-detail/${e.id}`) as never,
                      )
                    }
                    style={{
                      paddingVertical: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <Text style={{ color: colors.blue }}>
                      {e.start_time.slice(0, 5)}–{e.end_time.slice(0, 5)} ·{" "}
                      {kindLabel(e.work_kind, it)} ·{" "}
                      {
                        {
                          draft: it ? "Bozza" : "Draft",
                          submitted: it ? "Inviato" : "Submitted",
                          approved: it ? "Approvato" : "Approved",
                          rejected: it ? "Da correggere" : "Changes requested",
                        }[e.status]
                      }
                    </Text>
                    <Text>
                      {sites.find((s) => s.id === e.job_site_id)?.name ||
                        e.intervention_title}
                    </Text>
                  </Pressable>
                ))}
              </Card>
              {entry.rejection_note ? (
                <Card>
                  <Text style={{ color: colors.red }}>
                    {it ? "Modifiche richieste: " : "Requested changes: "}
                    {entry.rejection_note}
                  </Text>
                </Card>
              ) : null}
              <Card style={{ gap: 12 }}>
                <Text style={{ fontWeight: "800" }}>
                  {it ? "Categoria" : "Category"}
                </Text>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                >
                  {(
                    [
                      "cantiere",
                      "intervento",
                      "permesso",
                      "ferie",
                      "malattia",
                    ] as WorkKind[]
                  ).map((k) => (
                    <Pressable
                      key={k}
                      disabled={!editable}
                      accessibilityRole="button"
                      accessibilityState={{ selected: entry.work_kind === k }}
                      onPress={() => {
                        if (!abs)
                          workBreaks.current[entry.id] = entry.break_minutes;
                        patch({
                          work_kind: k,
                          job_site_id:
                            k === "cantiere" ? entry.job_site_id : null,
                          break_minutes: isLeave(k)
                            ? 0
                            : (workBreaks.current[entry.id] ??
                              emptyForm.break_minutes),
                        });
                      }}
                      style={{
                        minHeight: 48,
                        maxWidth: "100%",
                        justifyContent: "center",
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor:
                          entry.work_kind === k ? colors.primary : colors.blueSoft,
                      }}
                    >
                      <Text
                        style={{
                          color: entry.work_kind === k ? colors.primaryText : colors.blue,
                        }}
                      >
                        {kindLabel(k, it)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {entry.work_kind === "cantiere" ? (
                  <>
                    {siteError ? (
                      <>
                        <Text style={{ color: colors.red }}>{siteError}</Text>
                        <SecondaryButton
                          label={it ? "Riprova cantieri" : "Retry sites"}
                          onPress={refreshSites}
                        />
                      </>
                    ) : null}
                    {!sites.length && !siteError ? (
                      <Text>
                        {it
                          ? "Nessun cantiere assegnato. Chiedi all’amministratore oppure seleziona Intervento."
                          : "No assigned sites. Ask your admin or choose Service call."}
                      </Text>
                    ) : null}
                    {sites.map((s) => (
                      <Pressable
                        key={s.id}
                        disabled={!editable}
                        accessibilityRole="button"
                        accessibilityState={{ selected: entry.job_site_id === s.id }}
                        onPress={() => patch({ job_site_id: s.id })}
                        style={{
                          minHeight: 48,
                          justifyContent: "center",
                          padding: 12,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor:
                            entry.job_site_id === s.id
                              ? colors.blue
                              : colors.border,
                          backgroundColor:
                            entry.job_site_id === s.id
                              ? colors.blueSoft
                              : colors.card,
                        }}
                      >
                        <Text>
                          {s.name} · {s.city}
                        </Text>
                      </Pressable>
                    ))}
                  </>
                ) : null}
                {entry.work_kind === "intervento" ? (
                  <Field
                    label={
                      it
                        ? "Cliente, indirizzo / titolo intervento"
                        : "Customer, address / job title"
                    }
                    value={entry.intervention_title}
                    editable={editable}
                    onChangeText={(v) => patch({ intervention_title: v })}
                  />
                ) : null}
                <View
                  style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}
                >
                  <View style={{ flex: 1, minWidth: 110 }}>
                    <Field
                      label={it ? "Inizio (HH:MM)" : "Start (HH:MM)"}
                      value={entry.start_time.slice(0, 5)}
                      editable={editable}
                      onChangeText={(v) => patch({ start_time: v })}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 110 }}>
                    <Field
                      label={it ? "Fine (HH:MM)" : "End (HH:MM)"}
                      value={entry.end_time.slice(0, 5)}
                      editable={editable}
                      onChangeText={(v) => patch({ end_time: v })}
                    />
                  </View>
                </View>
                <Field
                  label={it ? "Pausa (minuti)" : "Break (minutes)"}
                  keyboardType="numeric"
                  editable={editable}
                  value={String(entry.break_minutes)}
                  onChangeText={(v) =>
                    patch({
                      break_minutes: Number(v.replace(/\D/g, "").slice(0, 4)),
                    })
                  }
                />
                <Field
                  label={
                    abs
                      ? it
                        ? "Note (facoltative)"
                        : "Notes (optional)"
                      : it
                        ? "Lavoro eseguito"
                        : "Work completed"
                  }
                  multiline
                  value={entry.description}
                  editable={editable}
                  onChangeText={(v) => patch({ description: v })}
                />
                {!abs ? (
                  <Field
                    label={it ? "Problemi / note" : "Problems / notes"}
                    multiline
                    value={entry.problems || ""}
                    editable={editable}
                    onChangeText={(v) => patch({ problems: v })}
                  />
                ) : null}
              </Card>
              {!abs ? (
                <Card style={{ gap: 12 }}>
                  <Text style={{ fontSize: 18, fontWeight: "800" }}>
                    {it ? "Materiali e documenti" : "Materials and documents"}
                  </Text>
                  <Text>
                    {it
                      ? "Fotografa scontrini, DDT o materiali, oppure scrivi nomi e quantità. Indica se acquistati, prelevati dal magazzino o restituiti. L’amministratore verifica il magazzino."
                      : "Photograph receipts, delivery notes or materials, or write names and quantities. Say whether purchased, taken from stock or returned. Your admin reviews inventory."}
                  </Text>
                  <Field
                    label={
                      it ? "Materiali (testo libero)" : "Materials (free text)"
                    }
                    multiline
                    value={entry.material_notes}
                    editable={editable}
                    onChangeText={(v) => patch({ material_notes: v })}
                  />
                  {existingPhotos.map((p) => (
                    <ReportPhoto
                      key={p.id}
                      uri={p.url}
                      storagePath={p.path}
                      style={{ width: "100%", height: 180, borderRadius: 14 }}
                    />
                  ))}
                  {photos.map((p, i) => (
                    <View key={`${p.uri}-${i}`} style={{ gap: 6 }}>
                      <ReportPhoto
                        uri={p.uri}
                        style={{ width: "100%", height: 150, borderRadius: 14 }}
                      />
                      <SecondaryButton
                        label={it ? "Rimuovi foto" : "Remove photo"}
                        onPress={() =>
                          setPhotos((old) => old.filter((_, j) => j !== i))
                        }
                      />
                    </View>
                  ))}
                  {editable ? (
                    <>
                      <SecondaryButton
                        label={it ? "Scatta foto" : "Take photo"}
                        onPress={() => pick(true)}
                      />
                      <SecondaryButton
                        label={
                          it
                            ? "Carica foto / documento"
                            : "Upload photo / document"
                        }
                        onPress={() => pick(false)}
                      />
                    </>
                  ) : null}
                </Card>
              ) : null}
              {editable ? (
                <>
                  <PrimaryButton
                    label={
                      busy
                        ? it
                          ? "Salvataggio…"
                          : "Saving…"
                        : it
                          ? "Salva bozza / modifiche"
                          : "Save draft / changes"
                    }
                    disabled={busy}
                    onPress={() => save(false)}
                  />
                  {!admin ? (
                    <PrimaryButton
                      label={it ? "Invia report" : "Submit report"}
                      disabled={busy}
                      onPress={() => save(true)}
                    />
                  ) : entry.status === "submitted" ||
                    entry.status === "rejected" ? (
                    <PrimaryButton
                      label={it ? "Salva e approva" : "Save and approve"}
                      disabled={busy}
                      onPress={() => save(false, true)}
                    />
                  ) : null}
                </>
              ) : (
                <Text style={{ color: colors.green }}>
                  {it
                    ? "Report inviato. Puoi aggiungere un’altra attività."
                    : "Report submitted. You can add another work entry."}
                </Text>
              )}
              {!reportId ? (
                <SecondaryButton
                  label={
                    it ? "+ Nuova attività della giornata" : "+ New work entry"
                  }
                  onPress={() => {
                    if (
                      photos.length ||
                      (entry.revision ? dirty : !isUntouched(entry))
                    ) {
                      setError(
                        it ? "Salva prima la bozza." : "Save your draft first.",
                        true,
                      );
                      return;
                    }
                    startNew({ ...newEntry(), work_date: entry.work_date });
                    showTop();
                  }}
                />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
      <AppDialog visible={successOpen} onClose={() => setSuccessOpen(false)}>
          <Card style={{ width: "100%", maxWidth: 420, gap: 18 }}>
            <View
              style={{
                alignSelf: "center",
                backgroundColor: colors.greenSoft,
                width: 64,
                height: 64,
                borderRadius: 32,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: colors.green, fontSize: 34 }}>✓</Text>
            </View>
            <Text
              style={{ fontSize: 24, fontWeight: "900", textAlign: "center" }}
            >
              {it ? "Fatto!" : "Done!"}
            </Text>
            <Text style={{ textAlign: "center" }}>
              {admin
                ? it
                  ? "Il report è stato approvato."
                  : "The report has been approved."
                : it
                  ? "Il report è stato inviato correttamente."
                  : "Your report was submitted successfully."}
            </Text>
            <PrimaryButton
              label={it ? "Chiudi" : "Close"}
              onPress={() => setSuccessOpen(false)}
            />
          </Card>
      </AppDialog>
    </Screen>
  );
}
