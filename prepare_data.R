# ==============================================================================
# Prepara les dades agregades per a la visualització storytelling
# Entrada:  ../hotel_bookings.csv
# Sortida:  ../storytelling/data/data.js
# Ús (des de la carpeta PAC 3):  Rscript scripts/prepare_data.R
# ==============================================================================
invisible(Sys.setlocale("LC_CTYPE", "en_US.UTF-8"))  # accents correctes des de Rscript
suppressMessages({ library(tidyverse); library(lubridate); library(jsonlite) })

raw <- read.csv("hotel_bookings.csv")
raw$dia  <- as_date(paste(raw$arrival_date_year, raw$arrival_date_month,
                          raw$arrival_date_day_of_month), format = "%Y %B %d")
raw$nits <- raw$stays_in_weekend_nights + raw$stays_in_week_nights
raw$hotel_ca <- ifelse(raw$hotel == "City Hotel", "Lisboa", "Algarve")

# --- Neteja (la mateixa que el notebook hotel_bookings.R) ---------------------
x <- raw
x$children[is.na(x$children)] <- 0
x <- x %>% filter(adults < 5, children < 5, babies < 5,
                  adr > 0, adr < 1000, nits > 0,
                  adults + children + babies > 0)
x$ingres <- x$adr * x$nits
x$mes <- month(x$dia)
x$NR <- x$deposit_type == "Non Refund"

r3 <- function(v) round(v, 4)

# --- 1. Resum per hotel -------------------------------------------------------
resum <- x %>% group_by(hotel = hotel_ca) %>%
  summarise(reserves = n(), taxa = r3(mean(is_canceled)),
            ingres_previst = round(sum(ingres)),
            ingres_cancelat = round(sum(ingres[is_canceled == 1])),
            nits_cancelades = sum(nits[is_canceled == 1]))
total <- list(reserves = nrow(x), taxa = r3(mean(x$is_canceled)),
              ingres_previst = round(sum(x$ingres)),
              ingres_cancelat = round(sum(x$ingres[x$is_canceled == 1])))

# --- 2. Taxa de cancel·lació per mes -----------------------------------------
mesos <- x %>% group_by(hotel = hotel_ca, mes) %>%
  summarise(reserves = n(), taxa = r3(mean(is_canceled)),
            antelacio = round(mean(lead_time)), .groups = "drop")

# --- 3. Antelació --------------------------------------------------------------
x$antelacio <- cut(x$lead_time, c(-1, 7, 30, 90, 180, 365, Inf),
                   labels = c("0–7 dies", "8–30 dies", "1–3 mesos",
                              "3–6 mesos", "6–12 mesos", "+1 any"))
ant <- function(d) d %>% group_by(antelacio) %>%
  summarise(reserves = n(), taxa = r3(mean(is_canceled)),
            ingres_cancelat = sum(ingres[is_canceled == 1])) %>%
  mutate(pct_ingres = r3(ingres_cancelat / sum(ingres_cancelat)),
         ingres_cancelat = round(ingres_cancelat), antelacio = as.character(antelacio))
antelacio <- list(totes = ant(x), sense_nr = ant(filter(x, !NR)))

# --- 4. Canal / segment de mercat ---------------------------------------------
noms_seg <- c("Online TA" = "Agències en línia", "Offline TA/TO" = "Agències i operadors",
              "Groups" = "Grups", "Direct" = "Directe", "Corporate" = "Empreses",
              "Aviation" = "Aviació")
segment <- x %>% mutate(seg = recode(market_segment, !!!noms_seg, .default = "Altres")) %>%
  group_by(seg) %>%
  summarise(reserves = n(), taxa = r3(mean(is_canceled)),
            ingres_cancelat = sum(ingres[is_canceled == 1])) %>%
  mutate(pct_ingres = r3(ingres_cancelat / sum(ingres_cancelat)),
         ingres_cancelat = round(ingres_cancelat)) %>%
  filter(seg != "Altres") %>% arrange(-ingres_cancelat)

# --- 5. Senyals del client ----------------------------------------------------
senyal <- function(nom, cond, si, no) {
  tibble(senyal = nom, grup = c(si, no),
         risc = c(TRUE, FALSE),
         reserves = c(sum(cond), sum(!cond)),
         taxa = r3(c(mean(x$is_canceled[cond]), mean(x$is_canceled[!cond]))))
}
senyals <- bind_rows(
  senyal("Historial", x$previous_cancellations > 0,
         "Ha cancel·lat abans", "No ha cancel·lat mai"),
  senyal("Peticions especials", x$total_of_special_requests == 0,
         "Cap petició", "Una o més peticions"),
  senyal("Fidelitat", x$is_repeated_guest == 0,
         "Client nou", "Client que repeteix")
)

# --- 6. Tipus de dipòsit i perfil Non Refund ----------------------------------
noms_dep <- c("No Deposit" = "Sense dipòsit", "Non Refund" = "No reemborsable",
              "Refundable" = "Reemborsable")
diposit <- x %>% group_by(tipus = noms_dep[deposit_type]) %>%
  summarise(reserves = n(), taxa = r3(mean(is_canceled))) %>% arrange(-reserves)

nr <- filter(x, NR); resta <- filter(x, !NR)
blocs <- nr %>% count(agent, dia, name = "mida")
perfil_nr <- list(
  reserves = nrow(nr),
  pct_blocs10 = r3(sum(blocs$mida[blocs$mida >= 10]) / nrow(nr)),
  pct_lisboa = r3(mean(nr$hotel_ca == "Lisboa")),
  pct_grups = r3(mean(nr$market_segment == "Groups")),
  pct_ingres_cancelat = r3(sum(nr$ingres[nr$is_canceled == 1]) /
                             sum(x$ingres[x$is_canceled == 1])),
  comparativa = tibble(
    mesura = c("Antelació mitjana (dies)", "Peticions especials per reserva",
               "Canvis per reserva", "% registrades com a clients de Portugal"),
    nr = c(mean(nr$lead_time), mean(nr$total_of_special_requests),
           mean(nr$booking_changes), 100 * mean(nr$country == "PRT")),
    resta = c(mean(resta$lead_time), mean(resta$total_of_special_requests),
              mean(resta$booking_changes), 100 * mean(resta$country == "PRT"))
  ) %>% mutate(nr = round(nr, 2), resta = round(resta, 2))
)

# --- 7. Ocupació i capacitat estimada (dades sense netejar) -------------------
finestra <- c(as_date("2015-08-01"), as_date("2017-07-31"))  # sense mesos incomplets
nits_raw <- raw %>% filter(nits > 0) %>% mutate(id = row_number()) %>%
  select(id, hotel = hotel_ca, dia, nits, is_canceled) %>%
  uncount(nits, .id = "k") %>% mutate(nit = dia + k - 1) %>%
  filter(nit >= finestra[1], nit <= finestra[2])
occ <- nits_raw %>% group_by(hotel, nit) %>%
  summarise(ocupades = sum(is_canceled == 0), cancelades = sum(is_canceled == 1),
            .groups = "drop")
cap <- occ %>% group_by(hotel) %>% summarise(cap = round(quantile(ocupades, .99)))
occ <- occ %>% left_join(cap, by = "hotel") %>%
  mutate(lliures = pmax(cap - ocupades, 0),
         buides_max = pmin(cancelades, lliures),          # podrien haver quedat buides
         reocupades = cancelades - buides_max)            # per força es van tornar a ocupar

# Ingrés cancel·lat per nit (dades netes) → part que podria haver quedat buida
ing_nit <- x %>% filter(is_canceled == 1) %>% select(hotel = hotel_ca, dia, nits, adr) %>%
  uncount(nits, .id = "k") %>% mutate(nit = dia + k - 1) %>%
  group_by(hotel, nit) %>% summarise(ingres_cancelat = sum(adr), .groups = "drop")
occ <- occ %>% left_join(ing_nit, by = c("hotel", "nit")) %>%
  mutate(ingres_cancelat = replace_na(ingres_cancelat, 0),
         ingres_perdut_max = ifelse(cancelades > 0,
                                    ingres_cancelat * buides_max / cancelades, 0))

ocupacio_diaria <- occ %>%
  transmute(hotel, nit = as.character(nit), ocupacio = r3(pmin(ocupades / cap, 1.05)))

nits_mes <- occ %>% mutate(mes = month(nit)) %>% group_by(hotel, mes) %>%
  summarise(reocupades = sum(reocupades), buides_max = sum(buides_max),
            ocupacio = r3(mean(ocupades / cap)), .groups = "drop")

reventa <- occ %>% group_by(hotel) %>%
  summarise(capacitat = first(cap), nits_cancelades = sum(cancelades),
            pct_reocupades_min = r3(sum(reocupades) / sum(cancelades)),
            ingres_cancelat = round(sum(ingres_cancelat)),
            ingres_perdut_max = round(sum(ingres_perdut_max)))

# --- Exporta ------------------------------------------------------------------
out <- list(total = total, resum = resum, mesos = mesos, antelacio = antelacio,
            segment = segment, senyals = senyals, diposit = diposit,
            perfil_nr = perfil_nr, reventa = reventa, nits_mes = nits_mes,
            ocupacio_diaria = ocupacio_diaria,
            finestra = as.character(finestra))
writeLines(paste0("// Generat per scripts/prepare_data.R — no editar a mà\nwindow.HB = ",
                  toJSON(out, dataframe = "rows", auto_unbox = TRUE, digits = NA), ";"),
           "storytelling/data/data.js")
print(reventa); print(resum); cat("OK\n")
