import { AppDialog } from "./AppDialog";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { useBusinessDate } from "@/hooks/useBusinessDate";
import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router, useFocusEffect } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Card, Field, PrimaryButton, Screen, SecondaryButton } from "./ui";
import { ReportPhoto } from "./ReportPhoto";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { fetchJobSites } from "@/lib/data";
import { errorMessage, TranslatedError } from "@/lib/errorMessages";
import {
  getEntry,
  listEntries,
  newEntry,
  saveEntry,
  entryHours,
  kindLabel,
  WorkEntry,
  WorkKind,
} from "@/lib/workEntries";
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
  const [entry, setEntry] = useState<WorkEntry>(() => {
    if (!reportId) {
      try {
        const cached = JSON.parse(localStorage.getItem(draftKey) || "null");
        if (cached?.id && cached?.work_date) {
          if (
            ["submitted", "approved"].includes(cached.status) &&
            cached.work_date !== today
          )
            return newEntry();
          return cached;
        }
      } catch {}
    }
    return newEntry();
  });
  const [dirty, setDirty] = useState(
    entry.revision > 0 && ["draft", "rejected"].includes(entry.status),
  );
  const [sites, setSites] = useState<JobSite[]>([]);
  const [entries, setEntries] = useState<WorkEntry[]>([]);
  const [photos, setPhotos] = useState<LocalReportPhoto[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<
    Array<{ id: string; url: string; path: string }>
  >([]);
  const [error, setError] = useState("");
  const [siteError, setSiteError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!reportId);
  const lock = useRef(false);
  const [successOpen, setSuccessOpen] = useState(false);
  useUpdateBlocker(dirty || busy || photos.length > 0);
  const patch = (values: Partial<WorkEntry>) => {
    setDirty(true);
    setEntry((e) => ({ ...e, ...values }));
  };
  useEffect(() => {
    if (!reportId && user) {
      try {
        localStorage.setItem(draftKey, JSON.stringify(entry));
      } catch {}
    }
  }, [entry, reportId, draftKey, user?.id]);
  const previousDay = useRef(today);
  useEffect(() => {
    if (
      previousDay.current !== today &&
      !reportId &&
      !busy &&
      !photos.length &&
      (entry.status === "submitted" || entry.status === "approved")
    ) {
      setEntry(newEntry());
      setExistingPhotos([]);
      setFeedback("");
    }
    previousDay.current = today;
  }, [today, reportId, busy, photos.length, entry.status]);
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
    Promise.all([getEntry(reportId), fetchReportDetail(reportId)])
      .then(([e, d]) => {
        if (alive) {
          setEntry(e);
          setExistingPhotos(d.photos);
          setLoaded(true);
        }
      })
      .catch((e) => {
        if (alive)
          setError(
            errorMessage(e, t, it ? "Impossibile caricare il report." : "Could not load the report."),
          );
      });
    return () => {
      alive = false;
    };
  }, [reportId]);
  const refreshDay = useCallback(async () => {
    if (!user || !/^\d{4}-\d{2}-\d{2}$/.test(entry.work_date)) return;
    try {
      setEntries(
        await listEntries(entry.worker_id || user.id, entry.work_date),
      );
      setHistoryError("");
    } catch (e) {
      setHistoryError(
        errorMessage(
          e,
          t,
          it ? "Impossibile caricare le attività del giorno." : "Could not load the day's entries.",
        ),
      );
    }
  }, [user?.id, entry.worker_id, entry.work_date, it, t]);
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
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(entry.work_date) ||
        !/^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?$/.test(entry.start_time) ||
        !/^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?$/.test(entry.end_time) ||
        !Number.isFinite(entry.break_minutes)
      )
        throw new TranslatedError(
          it
            ? "Controlla data, orari e pausa."
            : "Check date, hours and break.",
        );
      // Persist the entry before uploading; retries retain this ID and only failed photos.
      let saved = await saveEntry(entry, false);
      setEntry(saved);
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
      setDirty(false);
      if (submit || approve) setSuccessOpen(true);
      setExistingPhotos((await fetchReportDetail(saved.id)).photos);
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
  const abs = ["permesso", "ferie", "malattia"].includes(entry.work_kind);
  return (
    <Screen>
      <ScrollView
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
            onPress={() => router.back()}
          />
        ) : null}
        {error ? (
          <Card style={{ gap: 10 }}>
            <Text selectable style={{ color: colors.red }}>
              {error}
            </Text>
            {
              <SecondaryButton
                label={
                  it
                    ? "Ricarica versione salvata (scarta modifiche)"
                    : "Reload saved version (discard edits)"
                }
                onPress={async () => {
                  try {
                    setEntry(await getEntry(entry.id));
                    setError("");
                  } catch (e) {
                    setError(
                      errorMessage(
                        e,
                        t,
                        it ? "Impossibile ricaricare il report." : "Could not reload the report.",
                      ),
                    );
                  }
                }}
              />
            }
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
                      onPress={() =>
                        patch({
                          work_kind: k,
                          job_site_id:
                            k === "cantiere" ? entry.job_site_id : null,
                          break_minutes: [
                            "permesso",
                            "ferie",
                            "malattia",
                          ].includes(k)
                            ? 0
                            : entry.break_minutes,
                        })
                      }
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
                  onChangeText={(v) => patch({ break_minutes: Number(v) })}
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
                  ) : entry.status !== "approved" ? (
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
                      dirty ||
                      photos.length ||
                      (entry.status === "draft" &&
                        !entry.revision &&
                        (entry.description || entry.material_notes))
                    ) {
                      setError(
                        it ? "Salva prima la bozza." : "Save your draft first.",
                      );
                      return;
                    }
                    const e = newEntry();
                    e.work_date = entry.work_date;
                    setEntry(e);
                    setDirty(false);
                    setPhotos([]);
                    setExistingPhotos([]);
                    setFeedback("");
                    setError("");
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
