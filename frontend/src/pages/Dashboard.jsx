import { AlertCircle, Link2, Plus, RefreshCw, Unlink } from "lucide-react";
import { useEffect, useState } from "react";
import AppNav from "../components/AppNav.jsx";
import CategoryPieChart from "../components/charts/CategoryPieChart.jsx";
import ExportMenu from "../components/ExportMenu.jsx";
import ExportModal from "../components/ExportModal.jsx";
import KpiCard from "../components/KpiCard.jsx";
import LeadFilters, { EMPTY_FILTERS } from "../components/LeadFilters.jsx";
import LeadForm from "../components/LeadForm.jsx";
import PropertyFormModal from "../components/PropertyFormModal.jsx";
import PropertiesTable from "../components/PropertiesTable.jsx";
import PropertyFilters, { EMPTY_PROPERTY_FILTERS } from "../components/PropertyFilters.jsx";
import RecentContactsTable from "../components/RecentContactsTable.jsx";
import {
  createLead,
  createProperty,
  deleteLead,
  deleteProperty,
  disconnectGooglePeople,
  downloadLeadsExport,
  downloadPropertiesExport,
  getDashboardSummary,
  getGooglePeopleStatus,
  getLeads,
  getProperties,
  getPropertiesSummary,
  previewGooglePeopleContacts,
  syncGooglePeopleContacts,
  updateLead,
  updateProperty
} from "../services/dashboardApi.js";

const EMPTY_SUMMARY = {
  kpis: {
    total: 0,
    compradores: 0,
    alquiler: 0,
    vendedores: 0,
    otros: 0
  },
  categoryDistribution: []
};

const EMPTY_PROPERTIES_SUMMARY = {
  kpis: {
    total: 0,
    activas: 0,
    venta: 0,
    precioMedio: 0
  }
};

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  });
}

function stripLimit(filters) {
  const { limit, ...rest } = filters || {};
  return rest;
}

function hasMeaningfulFilters(filters) {
  return Object.values(stripLimit(filters)).some((value) => value !== undefined && value !== null && String(value).trim() !== "");
}

export default function Dashboard() {
  const [activeView, setActiveView] = useState("leads");
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [contacts, setContacts] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [propertiesSummary, setPropertiesSummary] = useState(EMPTY_PROPERTIES_SUMMARY);
  const [properties, setProperties] = useState([]);
  const [propertyFilters, setPropertyFilters] = useState(EMPTY_PROPERTY_FILTERS);
  const [propertiesLoaded, setPropertiesLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [propertiesLoading, setPropertiesLoading] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [deletingContactId, setDeletingContactId] = useState(null);
  const [googlePeopleStatus, setGooglePeopleStatus] = useState({ configured: false, connected: false, lastSyncAt: "" });
  const [googlePeopleSyncing, setGooglePeopleSyncing] = useState(false);
  const [googlePeoplePreview, setGooglePeoplePreview] = useState({ open: false, loading: false, data: null, selected: {} });
  const [savingProperty, setSavingProperty] = useState(false);
  const [deletingPropertyId, setDeletingPropertyId] = useState(null);
  const [exporting, setExporting] = useState({ section: "", format: "" });
  const [exportModal, setExportModal] = useState({ open: false, section: "leads" });
  const [leadModal, setLeadModal] = useState({ open: false, mode: "create", lead: null });
  const [propertyModal, setPropertyModal] = useState({ open: false, mode: "create", property: null });
  const [error, setError] = useState("");
  const [errorTitle, setErrorTitle] = useState("No se pudieron cargar los datos.");
  const [actionMessage, setActionMessage] = useState("");

  function clearError() {
    setError("");
    setErrorTitle("No se pudieron cargar los datos.");
  }

  function showError(title, caughtError) {
    console.error("[dashboard-ui]", title, caughtError);
    setErrorTitle(title);
    setError(caughtError.message || String(caughtError));
  }

  async function loadDashboard() {
    setLoading(true);
    clearError();

    try {
      const [nextSummary, nextContacts, nextGooglePeopleStatus] = await Promise.all([
        getDashboardSummary(),
        getLeads(EMPTY_FILTERS),
        getGooglePeopleStatus()
      ]);
      setSummary(nextSummary);
      setContacts(nextContacts);
      setGooglePeopleStatus(nextGooglePeopleStatus);
    } catch (loadError) {
      showError("No se pudieron cargar los datos.", loadError);
    } finally {
      setLoading(false);
    }
  }

  async function loadProperties(nextFilters = propertyFilters, loadErrorTitle = "No se pudieron cargar las propiedades.") {
    setPropertiesLoading(true);
    clearError();
    setActionMessage("");

    try {
      const [nextSummary, nextProperties] = await Promise.all([getPropertiesSummary(), getProperties(nextFilters)]);
      setPropertiesSummary(nextSummary);
      setProperties(nextProperties);
      setPropertiesLoaded(true);
      return true;
    } catch (loadError) {
      showError(loadErrorTitle, loadError);
      return false;
    } finally {
      setPropertiesLoading(false);
    }
  }

  async function handleSearch(event) {
    event.preventDefault();
    setSearchLoading(true);
    clearError();
    setActionMessage("");

    try {
      setContacts(await getLeads(filters));
    } catch (searchError) {
      showError("No se pudo ejecutar la busqueda.", searchError);
    } finally {
      setSearchLoading(false);
    }
  }

  async function handleClearFilters() {
    setFilters(EMPTY_FILTERS);
    setSearchLoading(true);
    clearError();
    setActionMessage("");

    try {
      setContacts(await getLeads(EMPTY_FILTERS));
    } catch (searchError) {
      showError("No se pudieron limpiar los filtros.", searchError);
    } finally {
      setSearchLoading(false);
    }
  }

  async function handleSaveLead(lead) {
    setSavingLead(true);
    clearError();
    setActionMessage("");

    try {
      if (leadModal.mode === "edit" && leadModal.lead?.id) {
        await updateLead(leadModal.lead.id, lead);
        setActionMessage("Lead actualizado correctamente.");
      } else {
        await createLead(lead);
        setActionMessage("Lead creado correctamente.");
      }
      setLeadModal({ open: false, mode: "create", lead: null });
      await loadDashboard();
    } catch (createError) {
      showError(leadModal.mode === "edit" ? "No se pudo actualizar el lead." : "No se pudo crear el lead.", createError);
    } finally {
      setSavingLead(false);
    }
  }

  async function handleDeleteLead(contact) {
    const label = contact.nombreCompleto || contact.email || contact.telefono || "este contacto";
    const confirmed = window.confirm(`Eliminar ${label}?\n\nEsta accion eliminara el contacto del CRM.`);
    if (!confirmed) return;

    setDeletingContactId(contact.id);
    clearError();
    setActionMessage("");

    try {
      await deleteLead(contact.id);
      const [nextSummary, nextContacts] = await Promise.all([getDashboardSummary(), getLeads(filters)]);
      setSummary(nextSummary);
      setContacts(nextContacts);
      setActionMessage("Contacto eliminado correctamente.");
    } catch (deleteError) {
      showError("No se pudo eliminar el contacto.", deleteError);
    } finally {
      setDeletingContactId(null);
    }
  }

  function openCreateLeadModal() {
    clearError();
    setActionMessage("");
    setLeadModal({ open: true, mode: "create", lead: null });
  }

  function openEditLeadModal(lead) {
    clearError();
    setActionMessage("");
    setLeadModal({ open: true, mode: "edit", lead });
  }

  function closeLeadModal() {
    if (!savingLead) setLeadModal({ open: false, mode: "create", lead: null });
  }

  function connectGooglePeople() {
    window.location.assign("/api/google/people/oauth/start");
  }

  async function handleGooglePeopleSync(forceFull = false) {
    setGooglePeopleSyncing(true);
    setGooglePeoplePreview({ open: false, loading: true, data: null, selected: {} });
    clearError();
    setActionMessage("");

    try {
      const preview = await previewGooglePeopleContacts({ forceFull });
      const selected = Object.fromEntries((preview.contacts || []).map((contact) => [contact.resourceName, true]));
      setGooglePeoplePreview({ open: true, loading: false, data: preview, selected });
    } catch (syncError) {
      showError("No se pudo sincronizar Google Contacts.", syncError);
      setGooglePeoplePreview({ open: false, loading: false, data: null, selected: {} });
    } finally {
      setGooglePeopleSyncing(false);
    }
  }

  async function confirmGooglePeopleSync() {
    const preview = googlePeoplePreview.data;
    if (!preview?.previewId) return;

    setGooglePeopleSyncing(true);
    clearError();
    setActionMessage("");

    try {
      const selectedResourceNames = Object.entries(googlePeoplePreview.selected)
        .filter(([, checked]) => checked)
        .map(([resourceName]) => resourceName);
      const result = await syncGooglePeopleContacts({ previewId: preview.previewId, selectedResourceNames });
      setGooglePeoplePreview({ open: false, loading: false, data: null, selected: {} });
      setActionMessage(`Google Contacts sincronizado: ${result.created || 0} nuevos anadidos.`);
      await loadDashboard();
    } catch (syncError) {
      showError("No se pudo sincronizar Google Contacts.", syncError);
    } finally {
      setGooglePeopleSyncing(false);
    }
  }

  function closeGooglePeoplePreview() {
    if (!googlePeopleSyncing) setGooglePeoplePreview({ open: false, loading: false, data: null, selected: {} });
  }

  function toggleGooglePeopleContact(resourceName) {
    setGooglePeoplePreview((current) => ({
      ...current,
      selected: {
        ...current.selected,
        [resourceName]: !current.selected[resourceName]
      }
    }));
  }

  function setAllGooglePeopleContacts(checked) {
    setGooglePeoplePreview((current) => ({
      ...current,
      selected: Object.fromEntries((current.data?.contacts || []).map((contact) => [contact.resourceName, checked]))
    }));
  }

  async function handleGooglePeopleDisconnect() {
    setGooglePeopleSyncing(true);
    clearError();
    setActionMessage("");

    try {
      await disconnectGooglePeople();
      setGooglePeopleStatus({ configured: googlePeopleStatus.configured, connected: false, lastSyncAt: "" });
      setActionMessage("Google Contacts desconectado.");
    } catch (disconnectError) {
      showError("No se pudo desconectar Google Contacts.", disconnectError);
    } finally {
      setGooglePeopleSyncing(false);
    }
  }

  function openCreatePropertyModal() {
    clearError();
    setActionMessage("");
    setPropertyModal({ open: true, mode: "create", property: null });
  }

  function openEditPropertyModal(property) {
    clearError();
    setActionMessage("");
    setPropertyModal({ open: true, mode: "edit", property });
  }

  function closePropertyModal() {
    if (!savingProperty) setPropertyModal({ open: false, mode: "create", property: null });
  }

  async function handleSaveProperty(propertyInput) {
    setSavingProperty(true);
    clearError();
    setActionMessage("");

    try {
      const successMessageBase =
        propertyModal.mode === "edit" && propertyModal.property?.id ? "Propiedad actualizada correctamente." : "Propiedad creada correctamente.";
      const successMessage = `${successMessageBase} WordPress ha confirmado la sincronizacion.`;

      if (propertyModal.mode === "edit" && propertyModal.property?.id) {
        await updateProperty(propertyModal.property.id, propertyInput);
      } else {
        await createProperty(propertyInput);
      }

      setPropertyModal({ open: false, mode: "create", property: null });
      await loadProperties(propertyFilters, "La propiedad se guardo, pero no se pudo recargar la lista.");
      setActionMessage(successMessage);
    } catch (saveError) {
      showError("No se pudo guardar la propiedad.", saveError);
    } finally {
      setSavingProperty(false);
    }
  }

  async function handleDeleteProperty(property) {
    const label = [property.referencia, property.titulo].filter(Boolean).join(" - ") || "esta propiedad";
    const confirmed = window.confirm(`Eliminar ${label}?\n\nSi tiene publicacion en WordPress, se enviara a la papelera. Esta accion tambien eliminara la fila de Baserow.`);
    if (!confirmed) return;

    setDeletingPropertyId(property.id);
    clearError();
    setActionMessage("");

    try {
      await deleteProperty(property.id);
      await loadProperties(propertyFilters, "La propiedad se elimino, pero no se pudo recargar la lista.");
      setActionMessage("Propiedad eliminada correctamente.");
    } catch (deleteError) {
      showError("No se pudo eliminar la propiedad.", deleteError);
    } finally {
      setDeletingPropertyId(null);
    }
  }

  async function handleLeadExport(format) {
    setExporting({ section: "leads", format: format.format });
    clearError();
    setActionMessage("");

    try {
      const { filename } = await downloadLeadsExport({
        format: format.format,
        scope: format.scope,
        filters: format.useCurrentFilters ? stripLimit(filters) : {},
        dateFrom: format.dateFrom,
        dateTo: format.dateTo
      });
      setActionMessage(`Descarga preparada: ${filename}`);
      setExportModal({ open: false, section: "leads" });
    } catch (exportError) {
      showError("No se pudo exportar el listado de leads.", exportError);
    } finally {
      setExporting({ section: "", format: "" });
    }
  }

  async function handlePropertyExport(format) {
    setExporting({ section: "propiedades", format: format.format });
    clearError();
    setActionMessage("");

    try {
      const { filename } = await downloadPropertiesExport({
        format: format.format,
        scope: format.scope,
        filters: format.useCurrentFilters ? stripLimit(propertyFilters) : {},
        dateFrom: format.dateFrom,
        dateTo: format.dateTo
      });
      setActionMessage(`Descarga preparada: ${filename}`);
      setExportModal({ open: false, section: "propiedades" });
    } catch (exportError) {
      showError("No se pudo exportar el listado de propiedades.", exportError);
    } finally {
      setExporting({ section: "", format: "" });
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    if (activeView === "propiedades" && !propertiesLoaded) {
      loadProperties();
    }
  }, [activeView, propertiesLoaded]);

  const kpis = summary.kpis || EMPTY_SUMMARY.kpis;
  const propertyKpis = propertiesSummary.kpis || EMPTY_PROPERTIES_SUMMARY.kpis;

  return (
    <main className="min-h-screen bg-field text-ink">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <AppNav activeView={activeView} onChange={setActiveView} />

        <header className="mb-6 flex flex-col gap-4 border-b border-ink/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-moss">CRM secundario</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-ink sm:text-4xl">
              {activeView === "leads" ? "Dashboard de contactos" : "Propiedades"}
            </h1>
          </div>
          {activeView === "leads" ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <ExportMenu
                disabled={Boolean(exporting.section)}
                busyFormat={exporting.section === "leads" ? exporting.format : ""}
                onOpen={() => setExportModal({ open: true, section: "leads" })}
              />
              <button
                type="button"
                onClick={openCreateLeadModal}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-ink px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-moss"
                title="Anadir lead"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Anadir lead
              </button>
              {googlePeopleStatus.connected ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleGooglePeopleSync(false)}
                    disabled={googlePeopleSyncing || googlePeoplePreview.loading}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink shadow-sm transition hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    title={googlePeopleStatus.lastSyncAt ? `Ultima sync: ${googlePeopleStatus.lastSyncAt}` : "Sincronizar Google Contacts"}
                  >
                    <RefreshCw className={`h-4 w-4 ${googlePeopleSyncing || googlePeoplePreview.loading ? "animate-spin" : ""}`} aria-hidden="true" />
                    Google sync
                  </button>
                  <button
                    type="button"
                    onClick={handleGooglePeopleDisconnect}
                    disabled={googlePeopleSyncing}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-ink/15 bg-white text-ink shadow-sm transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
                    title="Desconectar Google Contacts"
                    aria-label="Desconectar Google Contacts"
                  >
                    <Unlink className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={connectGooglePeople}
                  disabled={!googlePeopleStatus.configured}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink shadow-sm transition hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  title={googlePeopleStatus.configured ? "Conectar Google Contacts" : "Configura GOOGLE_PEOPLE_CLIENT_ID y GOOGLE_PEOPLE_CLIENT_SECRET"}
                >
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  Conectar Google
                </button>
              )}
              <button
                type="button"
                onClick={loadDashboard}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink shadow-sm transition hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                title="Actualizar datos"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
                Actualizar
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <ExportMenu
                disabled={Boolean(exporting.section)}
                busyFormat={exporting.section === "propiedades" ? exporting.format : ""}
                onOpen={() => setExportModal({ open: true, section: "propiedades" })}
              />
              <button
                type="button"
                onClick={openCreatePropertyModal}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-ink px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-moss"
                title="Anadir propiedad"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Anadir propiedad
              </button>
              <button
                type="button"
                onClick={() => loadProperties()}
                disabled={propertiesLoading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink shadow-sm transition hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                title="Actualizar propiedades"
              >
                <RefreshCw className={`h-4 w-4 ${propertiesLoading ? "animate-spin" : ""}`} aria-hidden="true" />
                Actualizar
              </button>
            </div>
          )}
        </header>

        {error ? (
          <section className="mb-5 flex items-start gap-3 rounded-lg border border-copper/25 bg-copper/10 p-4 text-sm text-ink">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-copper" aria-hidden="true" />
            <div>
              <p className="font-semibold">{errorTitle}</p>
              <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-ink/70">{error}</pre>
            </div>
          </section>
        ) : null}

        {actionMessage ? (
          <section className="mb-5 rounded-lg border border-moss/25 bg-moss/10 p-4 text-sm font-semibold text-moss">{actionMessage}</section>
        ) : null}

        {activeView === "leads" ? (
          <>
            <section className="grid w-full min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <KpiCard label="Total contactos" value={kpis.total} accent="moss" />
              <KpiCard label="Compradores" value={kpis.compradores} accent="steel" />
              <KpiCard label="Alquiler" value={kpis.alquiler} accent="copper" />
              <KpiCard label="Vendedores" value={kpis.vendedores} accent="clay" />
              <KpiCard label="Otros" value={kpis.otros} accent="moss" />
            </section>

            <section className="mt-5 grid w-full min-w-0 gap-5">
              <div className="w-full min-w-0 rounded-lg border border-ink/10 bg-white p-5 shadow-panel">
                <div className="mb-4">
                  <h2 className="font-display text-xl font-semibold">Distribucion por categoria</h2>
                  <p className="mt-1 text-sm text-ink/55">Clasificacion comercial de la tabla Clientes.</p>
                </div>
                {loading ? <div className="h-72 animate-pulse rounded-lg bg-field" /> : <CategoryPieChart data={summary.categoryDistribution || []} />}
              </div>
            </section>

            <section className="mt-5 grid w-full min-w-0 gap-5">
              <LeadFilters filters={filters} onChange={setFilters} onSearch={handleSearch} onClear={handleClearFilters} loading={searchLoading} />

              <div className="w-full min-w-0 rounded-lg border border-ink/10 bg-white p-5 shadow-panel">
                <div className="mb-4">
                  <h2 className="font-display text-xl font-semibold">Resultados</h2>
                  <p className="mt-1 text-sm text-ink/55">{contacts.length} leads encontrados.</p>
                </div>
                {loading || searchLoading ? (
                  <div className="h-72 animate-pulse rounded-lg bg-field" />
                ) : (
                  <RecentContactsTable
                    contacts={contacts}
                    deletingContactId={deletingContactId}
                    onDelete={handleDeleteLead}
                    onEdit={openEditLeadModal}
                  />
                )}
              </div>
            </section>

            <LeadForm
              open={leadModal.open}
              mode={leadModal.mode}
              lead={leadModal.lead}
              saving={savingLead}
              onClose={closeLeadModal}
              onSubmit={handleSaveLead}
            />
          </>
        ) : (
          <>
            <section className="grid w-full min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard label="Total propiedades" value={propertyKpis.total} accent="moss" />
              <KpiCard label="Activas" value={propertyKpis.activas} accent="steel" />
              <KpiCard label="En venta" value={propertyKpis.venta} accent="copper" />
              <section className="rounded-lg border border-ink/10 bg-white p-4 shadow-panel">
                <div className="mb-4 h-1.5 w-12 rounded-full border-clay/60 bg-clay/20 text-ink" />
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/55">Precio medio</p>
                <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">{formatCurrency(propertyKpis.precioMedio)}</p>
              </section>
            </section>

            <section className="mt-5 grid w-full min-w-0 gap-5">
              <PropertyFilters
                filters={propertyFilters}
                onChange={setPropertyFilters}
                onSearch={(event) => {
                  event.preventDefault();
                  loadProperties(propertyFilters);
                }}
                onClear={() => {
                  setPropertyFilters(EMPTY_PROPERTY_FILTERS);
                  loadProperties(EMPTY_PROPERTY_FILTERS);
                }}
                loading={propertiesLoading}
              />

              <div className="w-full min-w-0 rounded-lg border border-ink/10 bg-white p-5 shadow-panel">
                <div className="mb-4">
                  <h2 className="font-display text-xl font-semibold">Resultados</h2>
                  <p className="mt-1 text-sm text-ink/55">{properties.length} propiedades encontradas.</p>
                </div>
                {propertiesLoading ? (
                  <div className="h-72 animate-pulse rounded-lg bg-field" />
                ) : (
                  <PropertiesTable
                    properties={properties}
                    onEdit={openEditPropertyModal}
                    onDelete={handleDeleteProperty}
                    deletingPropertyId={deletingPropertyId}
                  />
                )}
              </div>
            </section>

            <PropertyFormModal
              open={propertyModal.open}
              mode={propertyModal.mode}
              property={propertyModal.property}
              saving={savingProperty}
              onClose={closePropertyModal}
              onSubmit={handleSaveProperty}
            />
          </>
        )}

        <ExportModal
          open={exportModal.open}
          title={exportModal.section === "leads" ? "Exportar leads" : "Exportar propiedades"}
          dateLabel={exportModal.section === "leads" ? "Fecha de importacion" : "Fecha de actualizacion"}
          hasActiveFilters={exportModal.section === "leads" ? hasMeaningfulFilters(filters) : hasMeaningfulFilters(propertyFilters)}
          disabled={Boolean(exporting.section)}
          onClose={() => {
            if (!exporting.section) setExportModal({ open: false, section: exportModal.section });
          }}
          onSubmit={exportModal.section === "leads" ? handleLeadExport : handlePropertyExport}
        />

        {googlePeoplePreview.open ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-6">
            <section className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-ink/10 bg-white shadow-xl">
              <div className="border-b border-ink/10 px-5 py-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">Confirmar Google Contacts</h2>
                    <p className="mt-1 text-sm text-ink/60">
                      {googlePeoplePreview.data?.newContactsCount || 0} contactos nuevos listos para anadir.
                      {googlePeoplePreview.data?.existingUpdatesCount ? ` ${googlePeoplePreview.data.existingUpdatesCount} ya existen y se omitiran.` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeGooglePeoplePreview}
                    disabled={googlePeopleSyncing}
                    className="rounded-md border border-ink/15 px-3 py-2 text-sm font-semibold text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cerrar
                  </button>
                </div>
                {googlePeoplePreview.data?.contacts?.length ? (
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAllGooglePeopleContacts(true)}
                      disabled={googlePeopleSyncing}
                      className="rounded-md border border-ink/15 px-3 py-2 text-sm font-semibold text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Marcar todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllGooglePeopleContacts(false)}
                      disabled={googlePeopleSyncing}
                      className="rounded-md border border-ink/15 px-3 py-2 text-sm font-semibold text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Desmarcar todos
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                {googlePeoplePreview.data?.contacts?.length ? (
                  <div className="divide-y divide-ink/10 rounded-lg border border-ink/10">
                    {googlePeoplePreview.data.contacts.map((contact) => (
                      <label key={contact.resourceName} className="flex cursor-pointer items-start gap-3 p-3 transition hover:bg-field">
                        <input
                          type="checkbox"
                          checked={Boolean(googlePeoplePreview.selected[contact.resourceName])}
                          onChange={() => toggleGooglePeopleContact(contact.resourceName)}
                          disabled={googlePeopleSyncing}
                          className="mt-1 h-4 w-4 rounded border-ink/30 text-moss focus:ring-moss"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">{contact.displayName || "Sin nombre"}</span>
                          <span className="mt-1 block truncate text-sm text-ink/60">
                            {[contact.email, contact.telefono, contact.organizacion].filter(Boolean).join(" · ") || contact.resourceName}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-ink/10 bg-field p-4 text-sm text-ink/65">No hay contactos nuevos para anadir despues del dedupe.</p>
                )}
              </div>

              <div className="flex flex-col gap-3 border-t border-ink/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink/60">
                  {Object.values(googlePeoplePreview.selected).filter(Boolean).length} seleccionados de {googlePeoplePreview.data?.newContactsCount || 0}.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={closeGooglePeoplePreview}
                    disabled={googlePeopleSyncing}
                    className="rounded-md border border-ink/15 px-4 py-2 text-sm font-semibold text-ink transition hover:bg-field disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={confirmGooglePeopleSync}
                    disabled={googlePeopleSyncing}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-moss disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${googlePeopleSyncing ? "animate-spin" : ""}`} aria-hidden="true" />
                    Sincronizar seleccionados
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </div>
    </main>
  );
}
