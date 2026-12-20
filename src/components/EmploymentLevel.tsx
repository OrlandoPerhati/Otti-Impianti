import React, { useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { Card } from "./ui";
import { employmentLevelLabel } from "@/i18n";
export const employmentLevels = {
  apprendista: "employmentLevels.apprendista",
  operaio_1: "employmentLevels.operaio_1",
  operaio_2: "employmentLevels.operaio_2",
  operaio_3: "employmentLevels.operaio_3",
  caposquadra: "employmentLevels.caposquadra",
};
export function LevelChoices({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {Object.entries(employmentLevels).map(([k, labelKey]) => (
        <Pressable
          key={k}
          accessibilityRole="button"
          accessibilityState={{ selected: value === k }}
          onPress={() => onChange(k)}
          style={{
            minHeight: 48,
            maxWidth: "100%",
            justifyContent: "center",
            padding: 12,
            borderRadius: 12,
            backgroundColor: value === k ? colors.primary : colors.blueSoft,
          }}
        >
          <Text style={{ color: value === k ? colors.primaryText : colors.blue }}>
            {t(labelKey)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function EmploymentLevel({ workerId }: { workerId: string }) {
  const { colors } = useTheme();

  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    supabase
      .from("profiles")
      .select("employment_level")
      .eq("id", workerId)
      .single()
      .then(({ data, error }) => {
        if (error) setError(errorMessage(error, t, t("live.loadError")));
        else setValue(data.employment_level);
      });
  }, [workerId]);
  async function change(v: string) {
    const { error } = await supabase.rpc("set_employment_level", {
      p_worker_id: workerId,
      p_level: v,
    });
    if (error) setError(errorMessage(error, t, t("errors.saveFailed")));
    else {
      setValue(v);
      setError("");
    }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ fontWeight: "800" }}>
        {t("employmentLevels.title")}
      </Text>
      {error ? <Text style={{ color: colors.red }}>{error}</Text> : null}
      {user?.role === "admin" ? (
        <LevelChoices value={value} onChange={change} />
      ) : (
        <Text>
          {employmentLevelLabel(value, language)}
        </Text>
      )}
    </Card>
  );
}
