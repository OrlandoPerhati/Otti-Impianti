import React, { useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { Card, Field, PrimaryButton, SecondaryButton } from "./ui";
import { fetchInventory } from "@/lib/data";
import { amountFromText } from "@/lib/amount";
import { errorMessage, TranslatedError } from "@/lib/errorMessages";
import { getEntry, MaterialLine, WorkEntry } from "@/lib/workEntries";
import { supabase } from "@/lib/supabase";
import { InventoryItem } from "@/types";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
/** A line as it is being typed: turned into a number too early, "2," became 2 and "2,5" became 25. */
type TypedLine = Omit<MaterialLine, "quantity"> & { quantity: string };

export function MaterialReview({
  id,
  onSaved,
}: {
  id: string;
  onSaved: () => void;
}) {
  const { colors } = useTheme();

  const { language, t } = useLanguage();
  const it = language === "it";
  const [entry, setEntry] = useState<WorkEntry | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [lines, setLines] = useState<TypedLine[]>([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  async function load() {
    try {
      const e = await getEntry(id);
      setEntry(e);
      let l = e.material_review || [];
      if (!l.length) {
        const { data, error } = await supabase
          .from("report_materials")
          .select("item_id,quantity")
          .eq("report_id", id);
        if (error) throw error;
        l = (data || []).map((r) => ({ ...r, kind: "warehouse" as const }));
      }
      setLines(
        l.map((line) => ({
          ...line,
          quantity: String(line.quantity).replace(".", it ? "," : "."),
        })),
      );
      setError("");
    } catch (e) {
      setError(
        errorMessage(
          e,
          t,
          it ? "Impossibile caricare la verifica dei materiali." : "Could not load the material check.",
        ),
      );
    }
  }
  useEffect(() => {
    void load();
    fetchInventory()
      .then(setItems)
      .catch((e) =>
        setError(
          errorMessage(e, t, it ? "Magazzino non disponibile." : "Inventory unavailable."),
        ),
      );
  }, [id]);
  const labels: Record<MaterialLine["kind"], string> = {
    warehouse: it ? "Prelievo magazzino" : "From warehouse",
    purchase: it ? "Acquisto per magazzino" : "Purchase for warehouse",
    return: it ? "Reso al magazzino" : "Return to warehouse",
    direct: it ? "Acquisto per il lavoro" : "Direct job purchase",
  };
  async function save() {
    if (!entry || busy) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const checked = lines.map((line) => ({
        ...line,
        quantity: amountFromText(line.quantity),
      }));
      if (checked.some((line) => !line.quantity))
        throw new TranslatedError(t("errors.quantityFormat"));
      const { error } = await supabase.rpc("review_entry_materials", {
        p_report_id: id,
        p_revision: entry.revision,
        p_lines: checked,
      });
      if (error) throw error;
      setFeedback(
        it
          ? "Materiali verificati e magazzino aggiornato."
          : "Materials reviewed and inventory updated.",
      );
      await load();
      onSaved();
    } catch (e) {
      setError(errorMessage(e, t, t("errors.saveFailed")));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card style={{ gap: 12 }}>
      <Text style={{ fontSize: 18, fontWeight: "800" }}>
        {it ? "Verifica materiali" : "Material review"}
      </Text>
      <Text>
        {entry?.material_reviewed_at
          ? it
            ? "Verificati"
            : "Reviewed"
          : it
            ? "Da verificare"
            : "Awaiting review"}
      </Text>
      {entry?.material_notes ? (
        <Text selectable>{entry.material_notes}</Text>
      ) : null}
      <Text>
        {it
          ? "Conferma le quantità totali di questo report. Le modifiche aggiornano solo la differenza. Gli acquisti per il lavoro non modificano il magazzino."
          : "Confirm the total quantities for this report. Changes apply only the difference. Direct job purchases do not change warehouse stock."}
      </Text>
      <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 12 }}>
        {lines.map((l, i) => (
          <View
            key={i}
            style={{
              gap: 8,
              borderWidth: 1,
              borderColor: colors.border,
              padding: 12,
              borderRadius: 12,
            }}
          >
            <Text style={{ fontWeight: "800" }}>
              {items.find((x) => x.id === l.item_id)?.name || l.item_id} (
              {items.find((x) => x.id === l.item_id)?.unit})
            </Text>
            <Field
              label={it ? "Quantità" : "Quantity"}
              keyboardType="decimal-pad"
              value={l.quantity}
              onChangeText={(v) =>
                setLines((old) =>
                  old.map((x, j) => (j === i ? { ...x, quantity: v } : x)),
                )
              }
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {(Object.keys(labels) as MaterialLine["kind"][]).map((k) => (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  onPress={() =>
                    setLines((old) =>
                      old.map((x, j) => (j === i ? { ...x, kind: k } : x)),
                    )
                  }
                  style={{
                    minHeight: 48,
                    maxWidth: "100%",
                    justifyContent: "center",
                    padding: 9,
                    backgroundColor:
                      k === l.kind ? colors.primary : colors.blueSoft,
                    borderRadius: 10,
                  }}
                >
                  <Text style={{ color: k === l.kind ? colors.primaryText : colors.blue, flexShrink: 1 }}>
                    {labels[k]}
                  </Text>
                </Pressable>
              ))}
            </View>
            <SecondaryButton
              label={it ? "Rimuovi" : "Remove"}
              onPress={() => setLines((old) => old.filter((_, j) => j !== i))}
            />
          </View>
        ))}
        <Field
          label={
            it ? "Cerca nel catalogo per aggiungere" : "Search catalogue to add"
          }
          value={search}
          onChangeText={setSearch}
        />
        {search
          ? items
              .filter((x) =>
                `${x.name} ${x.sku}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .slice(0, 12)
              .map((x) => (
                <SecondaryButton
                  key={x.id}
                  label={`+ ${x.name} (${x.quantity} ${x.unit})`}
                  onPress={() => {
                    setLines((old) => [
                      ...old,
                      { item_id: x.id, quantity: "1", kind: "warehouse" },
                    ]);
                    setSearch("");
                  }}
                />
              ))
          : null}
        <Text>
          {it
            ? "Articolo mancante? Crealo nella sezione Magazzino, poi riapri il report."
            : "Missing item? Create it in Inventory, then reopen this report."}
        </Text>
        {/* Next to the button: with a few materials the top of this card is out of sight on a phone. */}
        {error ? (
          <Text selectable style={{ color: colors.red }}>
            {error}
          </Text>
        ) : null}
        {feedback ? (
          <Text style={{ color: colors.green }}>{feedback}</Text>
        ) : null}
        <PrimaryButton
          label={
            busy
              ? "…"
              : it
                ? "Conferma verifica materiali"
                : "Confirm material review"
          }
          disabled={busy || !entry || entry.status !== "approved"}
          onPress={save}
        />
      </View>
    </Card>
  );
}
