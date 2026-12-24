import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { motion } from "motion/react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Coins,
  Copy,
  Grid2X2,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Truck,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import ReportsPage from "./ReportsPage";
import NavigationSettings,{useNavBookmarks} from "./NavigationSettings";
import {shortNavLabel} from "./navBookmarks";
import {createRefreshQueue} from "./refreshQueue";
import {useSidebarSwipe} from "./sidebarSwipe";
import {phoneLayoutQuery} from './mobileComfort';
import ComfortSettings from './ComfortSettings';
import QuantityPresets from './QuantityPresets';
import WorkspaceSearch from './WorkspaceSearch';
import OrderBrowse from './OrderBrowse';
import {useComfort,useDeviceSetting,validRecents,rememberRecent,productMatches,productAvailable} from './deviceConvenience';
import type {Recent} from './deviceConvenience';
import { usePageScrollLock } from "./pageScroll";
import {authPersistence} from "./api";
import {InstallSettings, useOnline} from "./AppComfort";
import ShortcutSharing from "./ShortcutSharing";
import SharedLabelReceiver from "./SharedLabelReceiver";
import ProductEditor from "./ProductEditor";
import {AccessibilitySettings,useAccessibility} from "./Accessibility";
import WhatsNew from "./WhatsNew";
import ProductHistory from "./ProductHistory";
import OrderFilters from "./OrderFilterPanel";
import OverviewSettings,{useOverviewPreferences} from "./OverviewSettings";
import BalanceAdjustment from "./BalanceAdjustment";
import AuditHistory from "./AuditHistory";
import AccountStatement from "./AccountStatement";
import {defaultOrderFilter,matchesOrderFilter,waitingDays,trackingCarrier,trackingURL} from "./orderFilters";
import {readShippingPreferences,writeShippingPreferences,rememberShippingItem} from "./shippingPreferences";
import {uploadShippingLabels} from "./shippingUploads";
import type {UploadState,UploadedLabel} from "./shippingUploads";
import {moveEntry} from "./productImprovements";
import {readDraft,writeDraft,removeDraft} from "./deviceDrafts";
import {validShippingDraft} from "./shippingDrafts";
import type {ShippingDraft} from "./shippingDrafts";
import ProductCategoryField from "./ProductCategoryField";
import {missingProductDetails} from "./productImprovements";
import {createProductDraftSaver} from "./productDraftSave";
import {primaryCatalogCode} from "./catalog";
import {productAssetURLs,productAssetBlob} from "./productAssets";
import LabelLinkImport from "./LabelLinkImport";
import ShippingLabelEditor from "./ShippingLabelEditor";
import AccountSwitcher from "./AccountSwitcher";
import { accountStore, signOutCurrentAccount } from "./accountAuth";
import { shippingChoices } from "./shippingChoices";
import Brand, { BrandMark } from "./Brand";
import JSZip from "jszip";
import DepopTools from "./DepopTools";
import { AppearanceSettings, ThemeToggle } from "./Theme";
import ListingPhoto from "./ListingPhoto";
import LabelStorageCheck from "./LabelStorageCheck";
import SellerAutoApproval from "./SellerAutoApproval";
import AccountAccessEditor from "./AccountAccessEditor";
import StockTrackingEditor from "./StockTrackingEditor";
import SellerNameEditor from "./SellerNameEditor";
import SellerPaymentTerms from "./SellerPaymentTerms";
import CreditRequestActions, {
  paymentStatus,
  needsPaymentVerification,
  creditOverview,
  amountOwed,
} from "./CreditRequestActions";
import {
  command,
  configured,
  db,
  read,
  signedLabel,
  upload,
  needsPasswordFlow,
  invitationFunction,
} from "./api";
import {
  money,
  netProfit,
  positiveInteger,
  validLabel,
  routeFromHash,
} from "./domain";
import type { Row } from "./domain";

const sellerNav = [
  ["Dashboard", LayoutDashboard],
  ["Browse Products", ShoppingBag],
  ["My Credits", Coins],
  ["Credit Requests", Wallet],
  ["Submit Shipping Label", Upload],
  ["My Orders", Truck],
  ["Activity", History],
  ["Depop Tools", Package],
  ["Settings", Settings],
] as const;
const adminNav = [
  ["Overview", LayoutDashboard],
  ["Products", ShoppingBag],
  ["Inventory", Box],
  ["Sellers", Users],
  ["Payment Verification", Wallet],
  ["Credit Requests", Coins],
  ["Fulfillment", Truck],
  ["Activity Logs", History],
  ["Reports", ClipboardList],
  ["Depop Tools", Package],
  ["Settings", Settings],
] as const;
const tables = [
  "products",
  "product_catalog_codes",
  "product_variants",
  "product_images",
  "listing_assets",
  "credit_balances",
  "credit_requests",
  "fulfillment_requests",
  "fulfillment_items",
  "shipping_labels",
  "order_status_history",
  "notifications",
  "profiles",
  "settings",
];
const date = (s: string) =>
  new Date(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const status = (s: string) => s.replaceAll("_", " ");
function Badge({ value }: { value: string }) {
  return (
    <span
      className={`badge ${["approved", "completed", "shipped", "accepted"].includes(value) ? "green" : ["rejected", "canceled", "suspended"].includes(value) ? "red" : ""}`}
    >
      {status(value)}
    </span>
  );
}
function Empty({
  icon: Icon = Package,
  title,
  children,
}: {
  icon?: typeof Package;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={26} />
      </div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  usePageScrollLock(true);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    (ref.current?.querySelector<HTMLElement>('[data-autofocus]')||ref.current?.querySelector<HTMLElement>('button,input,select,textarea'))?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key === "Tab") {
        const elements = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]",
          ) || [],
        ).filter((el) => el.offsetParent !== null);
        const first = elements[0],
          last = elements.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if(previous?.isConnected&&previous.getClientRects().length)previous.focus({preventScroll:true});else document.querySelector<HTMLElement>('[aria-label="Open navigation"]')?.focus({preventScroll:true});
    };
  }, []);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

const shippingMarketplaces=["Vinted","Depop","eBay","Etsy","Poshmark","Mercari","Facebook Marketplace","Whatnot","Grailed","Vestiaire Collective"];

export default function App() {
  const {reducedMotion}=useAccessibility();
  const [orderFilter,setOrderFilter]=useState({...defaultOrderFilter});
  const [session, setSession] = useState<any>(null),
    [loading, setLoading] = useState(configured),
    [data, setData] = useState<Record<string, Row[]>>({}),
    [page, setPage] = useState(routeFromHash(location.hash)),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [refreshing,setRefreshing]=useState(false),
    [refreshAfterSave,setRefreshAfterSave]=useState(false),
    [modal, setModal] = useState<ReactNode>(null),
    [matchedLabels, setMatchedLabels] = useState<File[]>([]),
    [sharedReadyId, setSharedReadyId] = useState(""),
    [shippingProgress,setShippingProgress]=useState(""),
    [toolsOpened, setToolsOpened] = useState(false),
    [showDeleted, setShowDeleted] = useState(false),
    [showDeletedCredits, setShowDeletedCredits] = useState(false),
    [showSuspendedSellers, setShowSuspendedSellers] = useState(false),
    [orderManagement, setOrderManagement] = useState(false),
    [accountControls, setAccountControls] = useState(false),
    [autoApprovalControls, setAutoApprovalControls] = useState(false),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("All categories"),
    [sort, setSort] = useState("newest"),
    [mobile, setMobile] = useState(false),
    [recovery, setRecovery] = useState(needsPasswordFlow),
    [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (page === "Depop Tools") setToolsOpened(true);
  }, [page, session?.user?.id]);
  const accountId = useRef<string | null>(null);
  const loadVersion = useRef(0);
  const maintenanceAttempt = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;
  const profile = data.profiles?.find((p) => p.id === session?.user.id),
    admin = profile?.role === "admin";
  const overviewLayout=useOverviewPreferences(session?.user.id||"signed-out",admin);
  const nav=admin?adminNav:sellerNav;
  const [sellerRemovalReady,setSellerRemovalReady]=useState(false);
  useEffect(()=>{let active=true;setSellerRemovalReady(false);if(admin&&db)void db.rpc('account_access_capabilities').then(({data})=>{if(active)setSellerRemovalReady(data?.remove_sellers===true);});return()=>{active=false;};},[admin,session?.user.id]);
  const defaultBookmarks=admin?["Overview","Inventory","Sellers","Fulfillment"]:["Dashboard","Browse Products","My Credits","My Orders"];
  const {bookmarks,setBookmarks}=useNavBookmarks(session?.user.id||"signed-out",admin?"admin":"seller",nav.map(([route])=>route),defaultBookmarks);
  const rows = (t: string) => {const found=(data[t] || []).filter((row) => t !== "products" || !row.merged_into);return t==="product_images"?found.sort((a,b)=>a.position-b.position):found;};
  const {value:comfort}=useComfort();
  const [recentPages,setRecentPages]=useDeviceSetting<Recent[]>(`gpop:recent-pages:${session?.user.id||'signed-out'}`,[],validRecents);
  const [recentProducts,setRecentProducts]=useDeviceSetting<Recent[]>(`gpop:recent-products:${session?.user.id||'signed-out'}`,[],validRecents);
  const [recentSearches,setRecentSearches]=useDeviceSetting<Recent[]>(`gpop:recent-searches:${session?.user.id||'signed-out'}`,[],validRecents);
  const [similarSearch,setSimilarSearch]=useState(false),[availableOnly,setAvailableOnly]=useState(false);
  const lastRecordedPage=useRef('');
  useEffect(()=>{const marker=`${session?.user.id}:${profile?.role}:${page}`;if(profile&&!profile.suspended&&!profile.removed_at&&nav.some(([route])=>route===page)&&lastRecordedPage.current!==marker){lastRecordedPage.current=marker;setRecentPages(rememberRecent(recentPages,page));}},[session?.user.id,profile?.role,page]);
  useEffect(()=>{setSimilarSearch(false);setAvailableOnly(false);},[session?.user.id]);
  const refreshQueue=useRef<{account:string|null;run:(fresh?:boolean)=>Promise<void>}|null>(null);
  const reloadNow = async () => {
    if (!db || accountId.current !== (session?.user.id || null)) return;
    setRefreshing(true);
    const version = ++loadVersion.current;
    const expectedAccount = session?.user.id || null;
    const current = () => version === loadVersion.current && expectedAccount === accountId.current;
    try {
      const next = Object.fromEntries(
        await Promise.all(tables.map(async (t) => [t, await read(t)])),
      );
      const me = next.profiles.find((p: Row) => p.id === session?.user.id);
      if (me?.role === "admin") {
        const extraTables=["invitations","payment_verifications","inventory_ledger","credit_ledger","administrator_audit_logs","fulfillment_internal_notes"];
        const extraRows=await Promise.all(extraTables.map(async t=>[t,await read(t,["inventory_ledger","credit_ledger","administrator_audit_logs"].includes(t)?{limit:100}:undefined)] as const));
        Object.assign(next,Object.fromEntries(extraRows));
      } else next.credit_ledger = await read("credit_ledger", { limit: 100 });
      try {
        const capabilities = await command("workspace_capabilities");
        if (!current()) return;
        setAccountControls(capabilities.account_controls === true);
        setAutoApprovalControls(capabilities.auto_approval === true);
        next.seller_billing = capabilities.account_controls
          ? await read("seller_billing")
          : [];
        if (
          me?.role === "admin" &&
          capabilities.data_retention &&
          Date.now() - maintenanceAttempt.current > 86400000
        ) {
          try {
            await command("maintain_workspace");
            maintenanceAttempt.current = Date.now();
          } catch {
            /* Retry during the next refresh; do not disable unrelated controls. */
          }
        }
        setOrderManagement(
          capabilities.order_management === true &&
            capabilities.credit_request_management === true,
        );
      } catch {
        if (!current()) return;
        setOrderManagement(false);
        setAccountControls(false);
        setAutoApprovalControls(false);
      }
      if (!current()) return;
      setData(next);
      const paths = [...next.product_images, ...next.listing_assets].map(
        (i: Row) => i.path,
      );
      if (paths.length) {
        const urls=await productAssetURLs(paths,async stored=>{
          const {data,error}=await db!.storage.from("product-assets").createSignedUrls(stored,3600);
          if(error)throw error;
          return Object.fromEntries((data||[]).map(item=>[item.path!,item.signedUrl!]));
        });
        if (!current()) return;
        setAssetUrls(urls);
      }
    } catch (e) {
      if (current()) setError((e as Error).message);
    } finally {
      if (current()) {setLoading(false);setRefreshing(false);}
    }
  };
  const reload=(fresh=false)=>{
    const account=session?.user.id || null;
    if(!refreshQueue.current || refreshQueue.current.account!==account) refreshQueue.current={account,run:createRefreshQueue(reloadNow)};
    return refreshQueue.current.run(fresh);
  };
  useEffect(() => {
    if (!db) return;
    const acceptSession = (s: any, event = "INITIAL_SESSION") => {
      const previous = accountId.current;
      const next = s?.user.id || null;
      if (s) {
        try { accountStore.remember(s); } catch { /* Active sign-in still works when browser storage is full. */ }
      } else if (event === "SIGNED_OUT" && previous) {
        try { accountStore.forget(previous); } catch { /* Supabase still clears the active session. */ }
      }
      if (previous !== next) {
        accountId.current = next;
        ++loadVersion.current;
        setData({}); setAssetUrls({}); setModal(null); setMatchedLabels([]);setSharedReadyId("");
        setToolsOpened(false); setNotice(""); setError(""); setBusy(false);setRefreshing(false);setRefreshAfterSave(false);
        setSearch(""); setCategory("All categories"); setMobile(false);
        setShowDeleted(false); setShowDeletedCredits(false); setShowSuspendedSellers(false);
        setAccountControls(false); setAutoApprovalControls(false); setOrderManagement(false);
        if (previous) setRecovery(false);
        maintenanceAttempt.current = 0;
        setLoading(!!s);
        if (previous || (event === "SIGNED_IN" && !needsPasswordFlow)) {
          setPage("Dashboard"); location.hash = "Dashboard";
        }
      }
      setSession(s);
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && s?.user.user_metadata?.needs_password)) setRecovery(true);
      if (!s) setLoading(false);
    };
    let receivedEvent = false;
    const { data: { subscription } } = db.auth.onAuthStateChange((event, s) => {
      receivedEvent = true; acceptSession(s, event);
    });
    db.auth.getSession().then(({ data: { session } }) => { if (!receivedEvent) acceptSession(session); });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (session) {
      void reload();
      const timer = setInterval(() => void reload(), 60000);
      const refreshOnFocus = () => void reload();
      window.addEventListener("focus", refreshOnFocus);
      return () => {
        clearInterval(timer);
        window.removeEventListener("focus", refreshOnFocus);
      };
    }
  }, [session]);
  useEffect(() => {
    const onHash = () => setPage(routeFromHash(location.hash));
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (!profile) return;
    const allowed = (admin ? adminNav : sellerNav).map(([p]) => p) as string[];
    if (!allowed.includes(page)) {
      const next = admin ? "Overview" : "Dashboard";
      setPage(next);
      location.hash = next;
    }
  }, [profile?.role, page]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const next = admin ? "Products" : "Browse Products";
        setPage(next);
        location.hash = next;
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLInputElement>('[aria-label="Search products"]')
            ?.focus(),
        );
      }
    };
    addEventListener("keydown", handler);
    return () => removeEventListener("keydown", handler);
  }, [admin]);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobile) return;
    const drawer = document.getElementById("workspace-navigation");
    drawer?.querySelector<HTMLButtonElement>(".navigation-close")?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobile(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobile]);
  usePageScrollLock(mobile);
  useSidebarSwipe(mobile,setMobile);
  useEffect(()=>{const query=matchMedia(phoneLayoutQuery);const resize=()=>{if(!query.matches)setMobile(false);};query.addEventListener('change',resize);return()=>query.removeEventListener('change',resize);},[]);
  useEffect(()=>{window.scrollTo({top:0,left:0,behavior:'instant'});},[page]);
  useEffect(()=>setOrderFilter({...defaultOrderFilter}),[session?.user.id]);
  const [selectedProductIds,setSelectedProductIds]=useState<string[]>([]);
  useEffect(()=>setSelectedProductIds([]),[session?.user.id]);
  const closeNavigation = () => {
    setMobile(false);
    menuButton.current?.focus();
  };
  const navigate = (p: string) => {
    if(p===page){window.scrollTo({top:0,left:0,behavior:'instant'});setMobile(false);return;}
    setPage(p);
    location.hash = p;
    setSearch("");
    setCategory("All categories");
    setMobile(false);
  };
  const run = async (
    fn: () => Promise<unknown>,
    message = "Saved successfully",
  ) => {
    if (busy) {setNotice("The previous action is still finishing. Please wait a moment.");return;}
    const expectedAccount = accountId.current;
    setRefreshAfterSave(false);
    setBusy(true);
    setError("");
    try {
      await fn();
      if (accountId.current !== expectedAccount) return;
      setNotice(message);
      setModal(null);
      setRefreshAfterSave(true);
      await reload(true);
    } catch (e) {
      if (accountId.current === expectedAccount) setError((e as Error).message);
    } finally {
      if (accountId.current === expectedAccount) {setBusy(false);setRefreshAfterSave(false);}
    }
  };
  const openAccounts = () => {
    if (busy || loading) return;
    setMobile(false);
    setModal(<Modal title="Switch account" close={() => setModal(null)}><AccountSwitcher currentId={session?.user.id} /></Modal>);
  };
  const act = (a: string, p: Row, msg?: string) =>
    run(() => command(a, p), msg);
  const accountAccess=(person:Row)=>{
    let expectedRole=person.role;
    const expectedAccount=accountId.current;
    setModal(<Modal title="Account access" close={()=>setModal(null)}><AccountAccessEditor person={person} self={person.id===session?.user.id} onRole={async role=>{
      const {error}=await db!.rpc('set_account_role',{target_id:person.id,new_role:role,expected_role:expectedRole});if(error)throw error;
      expectedRole=role;if(accountId.current===expectedAccount)await reload(true);
    }} onPassword={async password=>{
      const {data,error}=await db!.functions.invoke('manage-account',{body:{action:'set_password',user_id:person.id,password}});
      if(error){let message=error.message;try{message=(await error.context.json()).error||message;}catch{}throw Error(message);}
      if(!data?.ok)throw Error(data?.error||'Password could not be changed.');
    }}/></Modal>);
  };
  const variant = (id: string) =>
    rows("product_variants").find((x) => x.id === id);
  const product = (id: string) => rows("products").find((x) => x.id === id);
  const productName = (id: string) => {
    const v = variant(id);
    return `${product(v?.product_id || id)?.name || "Product"}${v?.name && v.name !== "Default" ? " · " + v.name : ""}`;
  };
  const person = (id: string) =>
    rows("profiles").find((x) => x.id === id)?.email || id.slice(0, 8);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Copied to clipboard");
    } catch {
      setError(
        "Clipboard access was denied. Select and copy the text manually.",
      );
    }
  };
  const confirmAction = (title: string, a: string, p: Row, reason = false) =>
    setModal(
      <Modal title={title} close={() => setModal(null)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act(a, { ...p, ...Object.fromEntries(f) });
          }}
        >
          <p className="muted">
            Review this action before confirming. Every credit and inventory
            change is recorded.
          </p>
          {reason && (
            <Field label="Reason (optional)">
              <textarea name="reason" maxLength={2000} />
            </Field>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setModal(null)}
            >
              Go back
            </button>
            <button className="primary" type="submit">
              {title.replace(/\?$/, "")}
            </button>
          </div>
        </form>
      </Modal>,
    );
  const requestCredits = (v: Row) =>
    setModal(
      <Modal title="Request product credits" close={() => setModal(null)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act(
              "request_credit",
              {
                variant_id: v.id,
                quantity: Number(f.get("quantity")),
                notes: f.get("notes"),
              },
              "Request submitted. Follow the payment instructions in Credit Requests.",
            );
          }}
        >
          <p className="muted">
            {productName(v.id)} · {money(v.wholesale_cents)} per credit
          </p>
          <p className="info">
            {profile?.auto_approve_credits
              ? profile.payment_terms === "pay_later"
                ? "New requests can be approved automatically when stock is available. Payment remains due."
                : "New requests can be approved automatically after an administrator verifies your payment, subject to available stock."
              : "Your requests require administrator approval."}
          </p>
          <Field label="Number of credits">
            <input
              name="quantity"
              type="number"
              min="1"
              max="100000"
              defaultValue="1"
              required
              onChange={(e) => {
                const el = e.currentTarget.form?.querySelector("[data-total]");
                if (el)
                  el.textContent = money(
                    Number(e.target.value) * v.wholesale_cents,
                  );
              }}
            />
          </Field>
          <div className="total">
            Total to arrange offline{" "}
            <strong data-total>{money(v.wholesale_cents)}</strong>
          </div>
          <Field label="Notes (optional)">
            <textarea name="notes" maxLength={2000} />
          </Field>
          <div className="info">
            {rows("settings")[0]?.payment_instructions ||
              "Contact your administrator to arrange payment."}
            <br />
            {profile?.payment_terms === "pay_later"
              ? "Your account can pay later. Every request still needs administrator approval; approved credits remain payable until payment is verified."
              : "Your account pays upfront. Credits require verified payment and administrator approval."}
          </div>
          <button className="primary full" type="submit">
            Submit credit request <ArrowRight size={16} />
          </button>
        </form>
      </Modal>,
    );
  const downloadAsset = async (path: string, name: string) => {
    if (!db) return;
    try {
      const blob=await productAssetBlob(path,async stored=>{
        const {data,error}=await db!.storage.from("product-assets").download(stored);
        if(error)throw error;return data;
      });
      downloadBlob(blob, name);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const downloadAll = async (p: Row) => {
    if (!db) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      for (const [i, img] of rows("product_images")
        .filter((x) => x.product_id === p.id)
        .entries()) {
        const blob=await productAssetBlob(img.path,async stored=>{
          const {data,error}=await db!.storage.from("product-assets").download(stored);
          if(error)throw error;return data;
        });
        zip.file(`${i + 1}.${img.path.split(".").pop()}`, blob);
      }
      downloadBlob(
        await zip.generateAsync({ type: "blob" }),
        `${p.name}-images.zip`,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const showProduct = (p: Row) => {
    if(session?.user.id)setRecentProducts(rememberRecent(recentProducts,p.id));
    const vs = rows("product_variants").filter((v) => v.product_id === p.id);
    setModal(
      <Modal key={`product-${p.id}`} title={p.name} close={() => setModal(null)}>
        <div className="gallery">
          {rows("product_images")
            .filter((x) => x.product_id === p.id)
            .map((im, i) => (
              <button
                key={im.id}
                onClick={() =>
                  void downloadAsset(
                    im.path,
                    `${p.name}-${i + 1}.${im.path.split(".").pop()}`,
                  )
                }
                title="Download image"
              >
                <img src={assetUrls[im.path]} alt={`${p.name} ${i + 1}`} />
                <ArrowDownToLine size={16} />
              </button>
            ))}
        </div>
        <p>{p.description}</p>
        <div className="specs">
          <span>
            Condition <b>{p.condition}</b>
          </span>
          <span>
            Dimensions <b>{p.dimensions || "Not provided"}</b>
          </span>
          <span>
            Weight <b>{p.weight || "Not provided"}</b>
          </span>
        </div>
        <p className="prewrap">{p.specifications}</p>
        {!!Object.keys(p.attributes||{}).length&&<div className="specs">{Object.entries(p.attributes).map(([key,value])=><span key={key}>{key[0].toUpperCase()+key.slice(1)} <b>{String(value)}</b></span>)}</div>}
        {vs.map((v) => (
          <div className="variant-row" key={v.id}>
            <div>
              <strong>{v.name}</strong>
              <p>
                {money(v.wholesale_cents)} wholesale · {money(v.resale_cents)}{" "}
                suggested resale
              </p>
              <small>
                {v.track_stock===false?"∞":v.stock - v.committed} available ·{" "}
                {rows("credit_balances").find(
                  (b) =>
                    b.variant_id === v.id && b.seller_id === session?.user.id,
                )?.available || 0}{" "}
                of your credits
              </small>
            </div>
            <button className="primary" onClick={() => requestCredits(v)}>
              Request credits
            </button>
          </div>
        ))}
        <h3>Ready for your next listing</h3>
        <div className="button-row">
          <button
            className="secondary"
            onClick={() => void copy(p.name)}
          >
            <Copy size={15} />
            Copy title
          </button>
          <button
            className="secondary"
            onClick={() => void copy(p.description)}
          >
            <Copy size={15} />
            Copy description
          </button>
          <button
            className="secondary"
            onClick={() => void copy(p.specifications)}
          >
            <Copy size={15} />
            Copy specs
          </button>
          <button className="secondary" onClick={() => void downloadAll(p)}>
            <ArrowDownToLine size={15} />
            All photos
          </button>
        </div>
        {rows("listing_assets")
          .filter((a) => a.product_id === p.id)
          .map((a) => (
            <button
              className="asset"
              key={a.id}
              onClick={() => void downloadAsset(a.path, a.name)}
            >
              <ArrowDownToLine size={16} />
              {a.name}
            </button>
          ))}
        {p.depop_listing_url && <p><a href={p.depop_listing_url} target="_blank" rel="noopener noreferrer">View original Depop listing <ArrowUpRight size={13}/></a></p>}
        {vs.length ? <Profit cost={vs[0].wholesale_cents} resale={vs[0].resale_cents}/> : p.suggested_resale_cents!=null && <p className="info">Suggested resale: {money(p.suggested_resale_cents)}. Fulfillment price has not been set.</p>}
      </Modal>,
    );
  };
  const editProduct = (p: Row = {}) => {
    let saving=false;
    const sourceId=p.id||p.__copy_media_id;
    const originalMedia=rows("product_images").filter(image=>image.product_id===sourceId).map(image=>({id:image.id,path:image.path,url:assetUrls[image.path]}));
    let expectedPaths=p.id?originalMedia.map(image=>image.path):[];
    const save=createProductDraftSaver(p,{
      save:async payload=>{
        const {data,error}=await db!.rpc('save_product_details',{payload});
        if(error)throw error;
        return data as {id:string;code:string};
      },
      upload:photo=>upload("product-assets",photo),
      media:async(productId,paths)=>{
        const {error}=await db!.rpc('set_product_media',{pid:productId,photos:paths,expected_paths:expectedPaths});
        if(error)throw error;expectedPaths=paths;
      },
    });
    setModal(<Modal title={p.id?"Edit product":"Create a product"} close={()=>{if(!saving)setModal(null);}}>
      <ProductEditor accountId={session?.user.id||""} product={p} products={rows("products")} categories={rows("products").map(product=>product.category)} code={primaryCatalogCode(p.id,rows("product_catalog_codes"))} codes={rows("product_catalog_codes")}
        initialMedia={originalMedia}
        onBusy={value=>{saving=value;}}
        onSave={async(fields,media,onIdentity)=>{
          await save(fields,media.flatMap(item=>item.file?[item.file]:[]),{media,onIdentity});
          setModal(null);setNotice("Product and photos saved across GPOP and Depop Tools.");await reload(true);
        }}/>
    </Modal>);
  };
  const addProductPhoto = (productId: string) => {
    let uploading = false;
    setModal(
      <Modal title="Add product photo" close={() => {
        if (!uploading) setModal(null);
      }}>
        <ListingPhoto onUpload={async (preparePhoto) => {
          uploading = true;
          try {
            const photo = await preparePhoto();
            const path = await upload("product-assets", photo);
            await command("add_image", { product_id: productId, path });
            setModal(null);
            setNotice("Product photo uploaded");
            await reload(true);
          } finally {
            uploading = false;
          }
        }} />
      </Modal>,
    );
  };
  const editVariant = (v: Row = {}, productId?: string) =>
    setModal(
      <Modal
        title={v.id ? "Edit variant" : "Add product variant"}
        close={() => setModal(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            void act("save_variant", {
              ...f,
              id: v.id || "",
              product_id: v.product_id || productId,
              wholesale_cents: Math.round(Number(f.wholesale) * 100),
              resale_cents: Math.round(Number(f.resale) * 100),
            });
          }}
        >
          {[
            ["name", "Variant name", v.name || "Default", "text"],
            ["sku", "SKU", v.sku || "", "text"],
            [
              "wholesale",
              "Wholesale price ($)",
              (v.wholesale_cents || 0) / 100,
              "number",
            ],
            [
              "resale",
              "Suggested resale price ($)",
              (v.resale_cents || 0) / 100,
              "number",
            ],
            ["low_stock", "Low stock threshold", v.low_stock ?? 5, "number"],
          ].map(([key, label, val, type]) => (
            <Field key={key} label={label as string}>
              <input
                name={key as string}
                type={type as string}
                defaultValue={val}
                min="0"
                step={type === "number" && key !== "low_stock" ? "0.01" : "1"}
                required
              />
            </Field>
          ))}
          <button className="primary full" type="submit">
            Save variant
          </button>
        </form>
      </Modal>,
    );
  const adjustment = (v: Row, seller?: string) =>
    setModal(
      <Modal
        title={seller ? "Adjust product credits" : "Adjust physical stock"}
        close={() => setModal(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act(seller ? "credit_adjust" : "stock_adjust", {
              variant_id: v.id,
              seller_id: seller,
              delta: Number(f.get("delta")),
              reason: f.get("reason"),
            });
          }}
        >
          <p>{productName(v.id)}</p>
          <Field label="Units to add or remove (use a negative number to remove)">
            <input name="delta" type="number" step="1" required />
          </Field>
          <Field label="Adjustment reason (optional)">
            <textarea name="reason" />
          </Field>
          <button className="primary full" type="submit">
            Record adjustment
          </button>
        </form>
      </Modal>,
    );
  const sellerOutstanding = (seller: string) =>
    rows("credit_requests")
      .filter((r) => r.seller_id === seller)
      .reduce((sum, r) => sum + amountOwed(r), 0) +
    (rows("seller_billing").find((b) => b.seller_id === seller)?.manual_cents ||
      0);
  const changeOutstanding = (seller: Row) => {
    const current=sellerOutstanding(seller.id);
    setModal(<Modal title="Change outstanding balance" close={()=>setModal(null)}><BalanceAdjustment name={seller.name||seller.email} current={current} onSave={(amount,reason)=>act('set_seller_outstanding',{seller_id:seller.id,amount_cents:amount,expected_cents:current,reason})}/></Modal>);
  };
  const setStock = (v: Row) =>
    setModal(
      <Modal title="Set physical stock" close={() => setModal(null)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void act("stock_set", {
              variant_id: v.id,
              stock: Number(f.get("stock")),
              reason: f.get("reason"),
            });
          }}
        >
          <p>{productName(v.id)}</p>
          <p>
            Current stock: {v.stock}. Committed: {v.committed}. Enter the total
            units physically on hand.
          </p>
          <Field label="New physical stock">
            <input
              name="stock"
              type="number"
              min={v.committed}
              step="1"
              defaultValue={v.stock}
              required
            />
          </Field>
          <Field label="Reason (optional)">
            <textarea name="reason" maxLength={2000} />
          </Field>
          <button className="primary full">Save stock count</button>
        </form>
      </Modal>,
    );
  const manageOrder = (o: Row) =>
    setModal(
      <Modal
        title={o.deleted_at ? "Restore order" : "Delete order"}
        close={() => setModal(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(o.deleted_at ? "restore_order" : "delete_order", {
              id: o.id,
              reason: new FormData(e.currentTarget).get("reason"),
            });
          }}
        >
          <p>
            <strong>{o.reference}</strong>
          </p>
          <p>
            {o.deleted_at
              ? "Restoring returns this record to the order list. A canceled order stays canceled; submit a new label to fulfill it."
              : ["pending_review", "accepted", "packaging"].includes(o.status)
                ? rows("fulfillment_items").some((i) => i.request_id === o.id && i.uncredited) ? "This cancels fulfillment and releases its uncredited stock reservation. Credits and outstanding balances stay unchanged." : "This cancels fulfillment and returns the units to the seller’s available credits. Physical stock and the seller’s stock commitment stay unchanged."
                : "This moves the record to Deleted orders. Shipment totals, stock, credits and payment records stay unchanged."}
          </p>
          <p>
            You can restore the record from Deleted orders. Its history and
            shipping labels are retained.
          </p>
          <Field label="Reason (optional)">
            <textarea name="reason" maxLength={2000} />
          </Field>
          <button className="primary full">
            {o.deleted_at ? "Restore order" : "Delete order"}
          </button>
        </form>
      </Modal>,
    );
  const viewOrder = (o: Row) =>
    setModal(
      <Modal key={`order-${o.id}`} title={o.reference} close={() => setModal(null)}>
        <Badge value={o.status} />
        <p>
          {o.marketplace} ·{" "}
          {o.marketplace_order_id || "No marketplace reference"}
        </p>
        <p className="prewrap">{o.notes}</p>
        {rows("fulfillment_items")
          .filter((i) => i.request_id === o.id)
          .map((i) => (
            <div className="variant-row" key={i.id}>
              {productName(i.variant_id || i.product_id)}{i.uncredited && <small>Uncredited · credits unchanged</small>}
              <b>× {i.quantity}</b>
            </div>
          ))}
        {rows("shipping_labels")
          .filter((l) => l.request_id === o.id)
          .map((l) => (
            <button
              className="asset"
              key={l.id}
              onClick={() =>
                void run(async () => {
                  const url = await signedLabel(l.path);
                  window.open(url, "_blank", "noopener,noreferrer");
                }, "Label opened with a link that expires in two minutes.")
              }
            >
              <ArrowDownToLine size={16} />
              {l.name}
            </button>
          ))}
        {o.tracking && (
          <p>
            Tracking: <strong>{o.tracking}</strong>{trackingURL(o.tracking,o.carrier)&&<> · <a href={trackingURL(o.tracking,o.carrier)} target="_blank" rel="noopener noreferrer">Track with {o.carrier||trackingCarrier(o.tracking)} <ArrowUpRight size={13}/></a></>}
          </p>
        )}
        <h3>Order timeline</h3>
        {o.deleted_at && (
          <p>
            Deleted {date(o.deleted_at)} · {o.deletion_reason}
          </p>
        )}
        {admin && (
          <button
            className="secondary"
            disabled={!orderManagement}
            onClick={() => manageOrder(o)}
          >
            {o.deleted_at ? "Restore order" : "Delete order"}
          </button>
        )}
        {rows("order_status_history")
          .filter((h) => h.request_id === o.id)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((h) => (
            <div className="timeline" key={h.id}>
              <Check size={15} />
              <div>
                <strong>{status(h.status)}</strong>
                <p>
                  {date(h.created_at)} {h.note && `· ${h.note}`}
                </p>
              </div>
            </div>
          ))}
        {admin && (
          <>
            <h3>Internal notes</h3>
            {rows("fulfillment_internal_notes")
              .filter((n) => n.request_id === o.id)
              .map((n) => (
                <p className="muted" key={n.id}>
                  {n.note} · {date(n.created_at)}
                </p>
              ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const note = new FormData(e.currentTarget).get("note");
                void run(async () => {
                  const { error: err } = await db!.rpc("add_internal_note", {
                    request: o.id,
                    note,
                  });
                  if (err) throw err;
                });
              }}
            >
              <Field label="Add internal note (administrators only)">
                <textarea name="note" required maxLength={4000} />
              </Field>
              <button className="secondary">Save internal note</button>
            </form>
          </>
        )}
        {admin &&
          !o.deleted_at &&
          ["pending_review", "accepted", "packaging", "shipped"].includes(
            o.status,
          ) && (
            <div className="button-row">
              {(o.status === "pending_review"
                ? ["accepted", "rejected"]
                : o.status === "accepted"
                  ? ["packaging", "shipped"]
                  : o.status === "packaging"
                    ? ["shipped"]
                    : ["completed"]
              ).map((st) => (
                <button
                  className="primary"
                  key={st}
                  onClick={() =>
                    st === "shipped"
                      ? setModal(
                          <Modal
                            title="Record shipment"
                            close={() => setModal(null)}
                          >
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void act("fulfillment_status", {
                                  id: o.id,
                                  status: st,
                                  tracking: new FormData(e.currentTarget).get(
                                    "tracking",
                                  ),
                                });
                              }}
                            >
                              <Field label="Tracking number">
                                <input name="tracking" required />
                              </Field>
                              <p className="muted">
                                Recording shipment deducts physical inventory
                                exactly once.
                              </p>
                              <button className="primary full">
                                Confirm shipment
                              </button>
                            </form>
                          </Modal>,
                        )
                      : confirmAction(
                          `Mark ${status(st)}`,
                          "fulfillment_status",
                          { id: o.id, status: st },
                          st === "rejected",
                        )
                  }
                >
                  {
                    {
                      accepted: "Accept order",
                      rejected: "Reject order",
                      packaging: "Start packaging",
                      shipped: "Record shipment",
                      completed: "Mark completed",
                    }[st]
                  }
                </button>
              ))}
            </div>
          )}
        {!admin && !o.deleted_at && o.status === "pending_review" && (
          <button
            className="secondary"
            onClick={() =>
              confirmAction(
                "Cancel pending fulfillment?",
                "cancel_fulfillment",
                { id: o.id },
              )
            }
          >
            Cancel fulfillment request
          </button>
        )}
      </Modal>,
    );
  const manageCreditRequest = (r: Row) =>
    setModal(
      <Modal
        title={
          r.deleted_at ? "Restore credit request" : "Delete credit request"
        }
        close={() => setModal(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              r.deleted_at ? "restore_credit_request" : "delete_credit_request",
              { id: r.id, reason: new FormData(e.currentTarget).get("reason") },
            );
          }}
        >
          <p>
            {productName(r.variant_id)} · {r.quantity} credits ·{" "}
            {money(r.quantity * r.unit_cents)}
          </p>
          <p>
            {r.deleted_at
              ? "Restore this record to the active list to manage it."
              : "Move this record to Deleted requests. You can restore it later. Deleting does not remove issued credits, change stock, refund payments, or cancel an amount owed. Use Sellers → View history → Adjust to remove unused credits separately."}
          </p>
          {amountOwed(r) > 0 && (
            <p>
              Amount still owed: <strong>{money(amountOwed(r))}</strong>. This
              remains included in outstanding purchases even while deleted.
            </p>
          )}
          <Field label="Reason (optional)">
            <textarea name="reason" maxLength={2000} />
          </Field>
          <button className="primary full">
            {r.deleted_at ? "Restore credit request" : "Delete credit request"}
          </button>
        </form>
      </Modal>,
    );
  const verify = (r: Row) =>
    setModal(
      <Modal title="Verify offline payment" close={() => setModal(null)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act("verify_payment", {
              id: r.id,
              ...Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          <div className="total">
            {person(r.seller_id)}
            <strong>
              {money(
                r.status === "approved"
                  ? amountOwed(r)
                  : r.quantity * r.unit_cents,
              )}
            </strong>
          </div>
          <p className="muted">
            Confirm the full amount was received outside GPOP Fulfillment.
            Verification settles an already approved purchase without issuing
            additional credits; an unapproved request still needs separate
            approval.
          </p>
          <Field label="Payment method">
            <input name="method" required />
          </Field>
          <Field label="Payment received at">
            <input type="datetime-local" name="paid_at" required />
          </Field>
          <Field label="Internal payment notes">
            <textarea name="notes" />
          </Field>
          <button className="primary full">Confirm funds received</button>
        </form>
      </Modal>,
    );
  const invite = () =>
    setModal(
      <Modal title="Invite a seller" close={() => setModal(null)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const email = new FormData(e.currentTarget).get("email");
            void run(async () => {
              const { error: err } = await db!.functions.invoke(
                invitationFunction,
                {
                  body: {
                    email,
                    redirectTo: location.origin + location.pathname,
                  },
                },
              );
              if (err) throw err;
            }, "Invitation email sent.");
          }}
        >
          <p className="muted">
            Single-use email invitation. Expires after{" "}
            {rows("settings")[0]?.invitation_hours || 24} hours.
          </p>
          <Field label="Seller email">
            <input name="email" type="email" required />
          </Field>
          <button className="primary full">Send invitation</button>
        </form>
      </Modal>,
    );

  const visibleProducts = rows("products")
    .filter(
      (p) =>
        (admin || !p.archived) &&
        productMatches(search,`${p.name} ${p.category} ${(p.tags||[]).join(" ")}`,rows("product_catalog_codes").filter(entry=>entry.product_id===p.id).map(entry=>entry.code),similarSearch) &&
        (!availableOnly||(!p.archived&&productAvailable(rows("product_variants").filter(variant=>variant.product_id===p.id)))) &&
        (category === "All categories" || p.category === category),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "price"
          ? Math.min(
              ...rows("product_variants")
                .filter((v) => v.product_id === a.id)
                .map((v) => v.wholesale_cents),
            ) -
            Math.min(
              ...rows("product_variants")
                .filter((v) => v.product_id === b.id)
                .map((v) => v.wholesale_cents),
            )
          : b.created_at.localeCompare(a.created_at),
    );
  const overview = creditOverview(
    rows("credit_requests"), rows("credit_balances"), rows("payment_verifications"),
  );
  const suspendedSellerCount = rows("profiles").filter(
    (person) => person.role === "seller" && person.suspended && !person.removed_at,
  ).length;
  const balanceRows = rows("credit_balances").filter(
    (b) => b.seller_id === session?.user.id,
  );
  const outstanding = rows("fulfillment_requests").filter((o) =>
    ["pending_review", "accepted", "packaging"].includes(o.status),
  );
  const unread = rows("notifications").filter((n) => !n.read_at).length;
  const catalog = (
    <>
      <div className="toolbar">
        <div className="search">
          <Search size={17} />
          <input
            aria-label="Search products"
            placeholder="Search products, categories…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&search.trim())setRecentSearches(rememberRecent(recentSearches,search.trim().slice(0,160)));}}
          />
          <kbd>Ctrl K</kbd>
        </div>
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option>All categories</option>
          {[...new Set(rows("products").map((p) => p.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <SlidersHorizontal size={17} />
        <select
          aria-label="Sort products"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="name">Name A–Z</option>
          <option value="price">Price: low to high</option>
        </select>
        <span className="view-icon">
          <Grid2X2 size={18} />
        </span>
      </div>
      <details className="catalog-conveniences"><summary>Search helpers &amp; availability</summary><div className="button-row"><label className="comfort-choice"><input type="checkbox" checked={similarSearch} onChange={e=>setSimilarSearch(e.target.checked)}/> Include similar spellings</label><label className="comfort-choice"><input type="checkbox" checked={availableOnly} onChange={e=>setAvailableOnly(e.target.checked)}/> Available products only</label><button type="button" className="secondary small" disabled={!search.trim()} onClick={()=>setRecentSearches(rememberRecent(recentSearches,search.trim().slice(0,160)))}>Save search</button></div>{recentSearches.length>0&&<><p className="muted">Recent saved searches</p><div className="button-row">{recentSearches.map(entry=><button type="button" className="secondary small" key={entry.id} onClick={()=>setSearch(entry.id)}>{entry.id}</button>)}<button type="button" className="secondary small" onClick={()=>setRecentSearches([])}>Clear search history</button></div></>}<p className="muted">Item-code searches stay exact. Similar spellings apply to product words only.</p></details>
      {recentProducts.some(entry=>rows('products').some(p=>p.id===entry.id&&(admin||!p.archived)))&&<details className="catalog-conveniences"><summary>Recently viewed products</summary><div className="button-row">{recentProducts.map(entry=>rows('products').find(p=>p.id===entry.id&&(admin||!p.archived))).filter((p):p is Row=>!!p).map(p=><button type="button" className="secondary small" key={p.id} onClick={()=>showProduct(p)}>{primaryCatalogCode(p.id,rows('product_catalog_codes'))} {p.name}</button>)}<button type="button" className="secondary small" onClick={()=>setRecentProducts([])}>Clear recently viewed</button></div></details>}
      {admin&&<div className="button-row"><button type="button" className="secondary" onClick={()=>setSelectedProductIds(selectedProductIds.length?[]:visibleProducts.slice(0,100).map(product=>product.id))}>{selectedProductIds.length?'Clear selection':'Select shown products'}</button>{selectedProductIds.length>0&&<button type="button" className="secondary" onClick={()=>setModal(<Modal title="Change selected categories" close={()=>setModal(null)}><p>{selectedProductIds.length} selected product(s) will use this category.</p><form onSubmit={event=>{event.preventDefault();const category=String(new FormData(event.currentTarget).get('category')||'');void run(async()=>{const {error}=await db!.rpc('bulk_product_category',{ids:selectedProductIds,category_name:category});if(error)throw error;setSelectedProductIds([]);},'Selected product categories updated.');}}><ProductCategoryField categories={rows('products').map(product=>product.category)}/><button className="primary">Apply category</button></form></Modal>)}>Change category ({selectedProductIds.length})</button>}</div>}
      <p className="results">
        {visibleProducts.length} products{" "}
        <span>Handpicked. Ready to list.</span>
      </p>
      {!visibleProducts.length ? (
        <Empty
          title={
            search||category!=="All categories"||availableOnly
              ? "No products match these filters"
              : configured?"Your next bestseller starts here":"Your catalog is ready to connect"
          }
        >
          {search||category!=="All categories"||availableOnly?<><p>Try fewer words or reset your filters.</p><button type="button" className="secondary" onClick={()=>{setSearch('');setCategory('All categories');setAvailableOnly(false);setSimilarSearch(false);}}>Clear product filters</button></>:configured?"Products added by your administrator will appear here.":"Connect your Supabase project to load your private product catalog."}
        </Empty>
      ) : (
        <div className="product-grid">
          {visibleProducts.map((p, i) => {
            const v = rows("product_variants")
              .filter((x) => x.product_id === p.id)
              .sort((a, b) => a.wholesale_cents - b.wholesale_cents)[0];
            const img = rows("product_images").find(
              (x) => x.product_id === p.id,
            );
            return (
              <motion.article
                className="product-card"
                key={p.id}
                initial={reducedMotion||comfort.simpleVisuals?false:{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reducedMotion||comfort.simpleVisuals?{duration:0}:{ delay: i * 0.035 }}
              >
                <button
                  className="product-image"
                  aria-label={`View ${p.name} details`}
                  onClick={() => showProduct(p)}
                >
                  {img&&!comfort.lowData ? (
                    <img src={assetUrls[img.path]} alt={p.name} loading="lazy" decoding="async" />
                  ) : (
                    <Package size={52} strokeWidth={1} />
                  )}
                  <span className="image-tag">{comfort.lowData&&img?'Open product for photo':p.category}</span>
                  {p.archived && <span className="archived">Archived</span>}
                </button>
                <div className="product-body">
                  <h3>{p.name}</h3>
                  {admin&&missingProductDetails(p,rows("product_images").filter(image=>image.product_id===p.id).length).length>0&&<small className="product-missing">Missing: {missingProductDetails(p,rows("product_images").filter(image=>image.product_id===p.id).length).join(', ')}</small>}
                  {!!p.tags?.length&&<div className="product-tags">{p.tags.map((tag:string)=><span key={tag}>{tag}</span>)}</div>}
                  <p className="product-meta">{rows("product_catalog_codes").filter((entry) => entry.product_id === p.id).map((entry) => entry.code).join(" · ")}</p>
                  <p className="product-meta">
                    {p.condition && <>{p.condition} · </>}
                    {v
                      ? v.track_stock===false?"∞ · no stock limit":`${v.stock - v.committed} units available`
                      : "Fulfillment price not set"}
                  </p>
                  {!v && p.suggested_resale_cents!=null && <div className="price-line"><span>Suggested resale</span><strong>{money(p.suggested_resale_cents)}</strong></div>}
                  {p.depop_listing_url && <a className="product-source" href={p.depop_listing_url} target="_blank" rel="noopener noreferrer">View Depop listing <ArrowUpRight size={13}/></a>}
                  {v && (
                    <>
                      <div className="price-line">
                        <span>Wholesale</span>
                        <strong>{money(v.wholesale_cents)}</strong>
                      </div>
                      <div className="price-line">
                        <span>Suggested resale</span>
                        <span>{money(v.resale_cents)}</span>
                      </div>
                      <div className="profit-line">
                        <span>Est. gross profit</span>
                        <strong>
                          +{money(v.resale_cents - v.wholesale_cents)}{" "}
                          <ArrowUpRight size={13} />
                        </strong>
                      </div>
                    </>
                  )}
                  <button
                    className="details-button"
                    onClick={() => showProduct(p)}
                  >
                    View product <ArrowRight size={16} />
                  </button>
                  {admin && (
                    <div className="admin-card-actions">
                      <label className="catalog-select"><input type="checkbox" checked={selectedProductIds.includes(p.id)} disabled={!selectedProductIds.includes(p.id)&&selectedProductIds.length>=100} onChange={event=>setSelectedProductIds(current=>event.target.checked?[...current,p.id]:current.filter(id=>id!==p.id))}/> Select product</label>
                      <button onClick={() => editProduct(p)}>
                        Edit product
                      </button>
                      <button onClick={()=>editProduct({...p,id:undefined,__copy_media_id:p.id,name:p.name+' (copy)',depop_listing_url:''})}>Duplicate product</button>
                      <button onClick={()=>setModal(<Modal title="Product edit history" close={()=>setModal(null)}><ProductHistory product={p}/></Modal>)}>Edit history</button>
                      <button onClick={() => editVariant({}, p.id)}>
                        Add variant
                      </button>
                      <button
                        onClick={() =>
                          confirmAction(
                            p.archived
                              ? "Restore product?"
                              : "Archive product?",
                            "archive_product",
                            { id: p.id, archived: !p.archived },
                          )
                        }
                      >
                        {p.archived ? "Restore" : "Archive"}
                      </button>
                      <button onClick={() => addProductPhoto(p.id)}>
                        Add photo
                      </button>
                      <label className="upload-link">
                        Listing asset
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f)
                              void run(async () =>
                                command("add_asset", {
                                  product_id: p.id,
                                  path: await upload("product-assets", f),
                                  name: f.name,
                                }),
                              );
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
      <div className="catalog-foot">
        <ShieldCheck size={16} /> Curated products. Reliable fulfillment. Your
        business, backed by us.
        <span>Profit estimates exclude marketplace fees and shipping.</span>
      </div>
    </>
  );

  const billingManualTotal = rows("seller_billing").reduce(
    (sum, b) => sum + b.manual_cents,
    0,
  );
  const automaticApproval = (seller: Row) =>
    setModal(
      <Modal title="Automatic credit approval" close={() => setModal(null)}>
        <SellerAutoApproval
          seller={seller}
          onSave={(payload) =>
            void act(
              "set_seller_auto_approval",
              payload,
              "Automatic approval setting saved.",
            )
          }
        />
      </Modal>,
    );
  const requests = (
    <div className="panel">
      <div className="panel-heading">
        <div>
          <h3>
            {admin && showDeletedCredits
              ? "Deleted credit requests"
              : page === "Payment Verification"
                ? "Offline payment queue"
                : "Credit requests"}
          </h3>
          {admin && (
            <button
              className="secondary"
              onClick={() => setShowDeletedCredits(!showDeletedCredits)}
            >
              {showDeletedCredits ? "Active requests" : "Deleted requests"}
            </button>
          )}
          <p>
            Credit requests follow each seller’s approval setting. Pay-upfront
            sellers must pay first; permitted pay-later sellers can be approved
            before payment.
          </p>
        </div>
      </div>
      <div className="total" style={{ padding: "15px 23px" }}>
        Total outstanding balance (including deleted requests){" "}
        <strong>
          {money(
            rows("credit_requests").reduce(
              (total, r) => total + amountOwed(r),
              billingManualTotal,
            ),
          )}
        </strong>
      </div>
      {admin && !orderManagement && (
        <p className="muted">
          Deleting and restoring requests needs the order-management database
          update.
        </p>
      )}
      <div className="info">
        {billingManualTotal > 0 && (
          <p>
            Includes {money(billingManualTotal)} in manual balances. An
            administrator can change these under Sellers → Change balance.
          </p>
        )}
        {rows("settings")[0]?.payment_instructions ||
          "Connect Supabase to load your payment instructions."}
      </div>
      {!rows("credit_requests").filter((r) =>
        admin && showDeletedCredits ? !!r.deleted_at : !r.deleted_at,
      ).length ? (
        <Empty
          icon={Wallet}
          title={
            admin && showDeletedCredits
              ? "No deleted credit requests"
              : "No credit requests yet"
          }
        >
          {admin && showDeletedCredits
            ? "Deleted requests can be restored here."
            : "Browse products to request your first product credits."}
        </Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product / seller</th>
                <th>Quantity</th>
                <th>Total</th>
                <th>Requested</th>
                <th>Approval / payment</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows("credit_requests")
                .filter((r) =>
                  admin && showDeletedCredits ? !!r.deleted_at : !r.deleted_at,
                )
                .filter(
                  (r) =>
                    showDeletedCredits ||
                    page !== "Payment Verification" ||
                    needsPaymentVerification(r, rows("payment_verifications")),
                )
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .map((r) => {
                  const verified =
                    paymentStatus(r) === "verified" ||
                    rows("payment_verifications").some(
                      (v) => v.request_id === r.id,
                    );
                  return (
                    <tr key={r.id}>
                      <td>
                        <strong>{productName(r.variant_id)}</strong>
                        <small>
                          {admin
                            ? person(r.seller_id)
                            : money(r.unit_cents) + " per credit"}
                        </small>
                        {r.notes && <small>{r.notes}</small>}
                        {r.decision_reason && (
                          <small>{r.decision_reason}</small>
                        )}
                      </td>
                      <td>{r.quantity}</td>
                      <td>
                        {money(r.unit_cents * r.quantity)}
                        {r.status === "approved" && (
                          <small>Outstanding: {money(amountOwed(r))}</small>
                        )}
                      </td>
                      <td>{date(r.created_at)}</td>
                      <td>
                        <Badge value={r.status} />
                        {r.deleted_at && (
                          <small>
                            Deleted {date(r.deleted_at)} · {r.deletion_reason}
                          </small>
                        )}
                        <small>
                          {r.payment_terms === "pay_later"
                            ? "Pay later"
                            : "Pay upfront"}{" "}
                          ·{" "}
                          {verified
                            ? "Payment verified"
                            : paymentStatus(r) === "reported"
                              ? "Payment reported"
                              : "Unpaid"}
                        </small>
                      </td>
                      <td>
                        {!r.deleted_at && (
                          <CreditRequestActions
                            request={r}
                            admin={admin}
                            verified={verified}
                            payLaterAllowed={
                              rows("profiles").find((p) => p.id === r.seller_id)
                                ?.payment_terms === "pay_later"
                            }
                            confirm={confirmAction}
                            verify={verify}
                          />
                        )}
                        {admin && (
                          <button
                            className="secondary small"
                            disabled={!orderManagement}
                            onClick={() => manageCreditRequest(r)}
                          >
                            {r.deleted_at
                              ? "Restore request"
                              : "Delete request"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
  const orderItemsById=new Map<string,Row[]>();
  for(const item of rows('fulfillment_items'))orderItemsById.set(item.request_id,[...(orderItemsById.get(item.request_id)||[]),item]);
  const orderScope=rows('fulfillment_requests').filter(order=>showDeleted?!!order.deleted_at:!order.deleted_at);
  const filteredOrders=orderScope.filter(order=>matchesOrderFilter(order,orderItemsById.get(order.id)||[],orderFilter)).filter(order=>[order.reference,order.marketplace,order.status,order.tracking,order.marketplace_order_id,person(order.seller_id),...(orderItemsById.get(order.id)||[]).map(item=>productName(item.variant_id||item.product_id))].join(' ').toLowerCase().includes(search.toLowerCase())).sort((a,b)=>orderFilter.sort==='oldest'?a.created_at.localeCompare(b.created_at):b.created_at.localeCompare(a.created_at));
  const openWorkspaceSearch=()=>{if(busy||loading||modal||!profile||profile.suspended)return;setMobile(false);setModal(<Modal key="workspace-search" title="Search workspace" close={()=>setModal(null)}><WorkspaceSearch pages={nav.map(([route])=>route)} products={rows('products')} codes={rows('product_catalog_codes')} orders={rows('fulfillment_requests').filter(order=>!order.deleted_at&&(admin||order.seller_id===session?.user.id))} recentPages={recentPages.map(entry=>entry.id).filter(route=>nav.some(([allowed])=>route===allowed))} admin={admin} onPage={route=>{setModal(null);navigate(route);}} onProduct={showProduct} onOrder={viewOrder}/></Modal>);};
  const openRecentPages=()=>{if(busy||loading||modal)return;setMobile(false);setModal(<Modal title="Recent pages" close={()=>setModal(null)}><div className="recent-pages">{recentPages.filter(entry=>nav.some(([allowed])=>entry.id===allowed)).map(entry=><button type="button" className="search-result" key={entry.id} onClick={()=>{setModal(null);navigate(entry.id);}}>{entry.id}</button>)}{!recentPages.length&&<p>Pages you visit will appear here.</p>}<button type="button" className="secondary" onClick={()=>{setRecentPages([]);setModal(null);}}>Clear recent pages</button></div></Modal>);};
  const orders = (
    <div className="panel">
      <div className="panel-heading">
        <h3>
          {showDeleted
            ? "Deleted orders"
            : admin
              ? "Fulfillment queue"
              : "Your orders"}
        </h3>
        {admin && (
          <button
            className="secondary"
            onClick={() => setShowDeleted(!showDeleted)}
          >
            {showDeleted ? "Active orders" : "Deleted orders"}
          </button>
        )}
        <div className="search">
          <Search size={16} />
          <input
            aria-label="Search orders"
            placeholder="Search reference, item, seller or tracking"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <OrderFilters account={session?.user.id||''} orders={orderScope} value={orderFilter} onChange={setOrderFilter}/>
      <p className="order-filter-count" role="status">{filteredOrders.length} of {orderScope.length} orders shown</p>
      {admin && !orderManagement && (
        <p className="muted">
          Order deletion and Set stock need the order-management database
          update. Existing stock adjustments work now.
        </p>
      )}
      {!rows("fulfillment_requests").filter((o) =>
        showDeleted ? !!o.deleted_at : !o.deleted_at,
      ).length ? (
        <Empty
          icon={Truck}
          title={
            showDeleted ? "No deleted orders" : "Your first shipment is next"
          }
        >
          {showDeleted
            ? "Orders you delete can be restored here."
            : "Submitted shipping labels and fulfillment updates will appear here."}
        </Empty>
      ) : (
        <OrderBrowse key={session?.user.id||'signed-out'} account={session?.user.id||''} orders={filteredOrders} items={rows('fulfillment_items')} admin={admin} person={person} productName={productName} onOpen={viewOrder}/>
      )}
    </div>
  );
  let content: ReactNode;
  if (["Browse Products", "Products"].includes(page)) content = catalog;
  else if (["Dashboard", "Overview"].includes(page))
    content = (
      <>
        {admin&&<div className="button-row overview-focus-toggle"><button type="button" className="secondary" onClick={()=>overviewLayout.update({...overviewLayout.value,attentionOnly:!overviewLayout.value.attentionOnly})}>{overviewLayout.value.attentionOnly?'Show full overview':'Show only items needing attention'}</button></div>}
        {admin&&overviewLayout.value.attentionOnly&&<section className="panel padded"><h3>Needs attention</h3><div className="attention-actions">{[[overview.paymentsToVerify,'Payments to verify','Payment Verification'],[overview.pendingRequests,'Pending credit requests','Credit Requests'],[outstanding.length,'Open fulfillments','Fulfillment'],[rows('product_variants').filter(variant=>variant.track_stock!==false&&variant.stock-variant.committed<=variant.low_stock).length,'Low stock variants','Inventory']].filter(([count])=>Number(count)>0).map(([count,label,route])=><button type="button" className="secondary" key={String(route)} onClick={()=>navigate(String(route))}>{String(label)} <strong>{Number(count)}</strong></button>)}</div>{overview.paymentsToVerify+overview.pendingRequests+outstanding.length===0&&<p>Payments, credit requests and fulfillment are caught up.</p>}</section>}
        <div className="welcome">
          <div className="welcome-copy">
            <span className="eyebrow">YOUR BUSINESS. OUR BACKING.</span>
            <h2>
              Good products.
              <br />
              Great possibilities.
            </h2>
            <p>Find your next bestseller. We’ll handle the fulfillment.</p>
            <button
              className="white-button"
              onClick={() => navigate(admin ? "Products" : "Browse Products")}
            >
              Explore the catalog <ArrowRight size={16} />
            </button>
          </div>
          <div className="welcome-art" aria-hidden="true">
            <div className="orbit o1" />
            <div className="orbit o2" />
            <div className="parcel">
              <BrandMark />
            </div>
            <div className="floating-check">
              <Check size={19} />
              Ready to ship
            </div>
          </div>
        </div>
        <div className="stats">
          {(admin
            ? [
                [
                  rows("profiles").filter(
                    (p) => p.role === "seller" && !p.suspended,
                  ).length,
                  "Active sellers",
                  Users,
                ],
                [
                  overview.paymentsToVerify,
                  "Payments to verify",
                  Wallet,
                ],
                [outstanding.length, "Open fulfillments", Truck],
                [
                  rows("product_variants").filter(
                    (v) => v.track_stock!==false && v.stock - v.committed <= v.low_stock,
                  ).length,
                  "Low stock variants",
                  Box,
                ],
                [
                  rows("invitations").filter(
                    (i) =>
                      !i.accepted_at && new Date(i.expires_at) > new Date(),
                  ).length,
                  "Pending invitations",
                  Users,
                ],
                [
                  overview.pendingRequests,
                  "Pending credit requests",
                  ClipboardList,
                ],
                [
                  overview.creditsIssued,
                  "Credits issued",
                  Coins,
                ],
                [
                  rows("fulfillment_requests").filter((o) =>
                    ["shipped", "completed"].includes(o.status),
                  ).length,
                  "Orders shipped",
                  Truck,
                ],
              ]
            : [
                [
                  balanceRows.reduce((s, b) => s + b.available, 0),
                  "Available credits",
                  Coins,
                ],
                [
                  balanceRows.reduce((s, b) => s + b.reserved, 0),
                  "Reserved credits",
                  Box,
                ],
                [outstanding.length, "Orders in progress", Truck],
                [
                  rows("fulfillment_requests").filter((o) =>
                    ["shipped", "completed"].includes(o.status),
                  ).length,
                  "Orders shipped",
                  Check,
                ],
              ]
          ).filter(([n,label])=>overviewLayout.value.cards.includes(String(label))&&(!overviewLayout.value.attentionOnly||['Payments to verify','Open fulfillments','Low stock variants','Pending invitations','Pending credit requests'].includes(String(label))&&Number(n)>0)).sort((a,b)=>overviewLayout.value.cards.indexOf(String(a[1]))-overviewLayout.value.cards.indexOf(String(b[1]))).map(([n, label, Icon]) => {
            const I = Icon as typeof Package;
            return (
              <div className="stat" key={label as string}>
                <div className="stat-label">
                  {label as string}
                  <I size={18} />
                </div>
                <strong>{configured ? (n as number) : "—"}</strong>
                <span>
                  {configured
                    ? "Your workspace, up to date"
                    : "Available after connection"}
                </span>
              </div>
            );
          })}
        </div>
        <div className="dashboard-columns">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>A little prep. A lot of potential.</h3>
                <p>Your path from product to doorstep.</p>
              </div>
              <span className="tiny-tag">THE GPOP WAY</span>
            </div>
            {[
              [
                "01",
                "Find your product",
                "Explore the catalog and download ready-to-use listing materials.",
                admin ? "Products" : "Browse Products",
              ],
              [
                "02",
                "Get your credits",
                "Request product credits and arrange payment with your administrator.",
                "Credit Requests",
              ],
              [
                "03",
                "Make a sale. Send a label.",
                "Upload your prepaid label. We pack it, ship it, and keep you updated.",
                admin ? "Fulfillment" : "Submit Shipping Label",
              ],
            ].map(([n, title, desc, to]) => (
              <button className="step-row" key={n} onClick={() => navigate(to)}>
                <span className="step-number">{n}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{desc}</p>
                </div>
                <ChevronRight size={17} />
              </button>
            ))}
          </section>
          <section className="panel activity-panel">
            <div className="panel-heading">
              <h3>Latest activity</h3>
              <button
                onClick={() => navigate(admin ? "Activity Logs" : "Activity")}
              >
                View all activity <ArrowUpRight size={14} />
              </button>
            </div>
            {rows("notifications")
              .slice()
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(0, 4)
              .map((n) => (
                <div className="activity-row" key={n.id}>
                  <div className="activity-dot" />
                  <div>
                    <p>{n.message}</p>
                    <small>{date(n.created_at)}</small>
                  </div>
                </div>
              ))}
            {!rows("notifications").length && (
              <Empty icon={History} title="A fresh start">
                Your workspace activity will appear here.
              </Empty>
            )}
          </section>
        </div>
        <div className="help-strip">
          <div className="help-icon">
            <HelpCircle size={22} />
          </div>
          <div>
            <strong>A partner in every order.</strong>
            <p>
              Questions about credits, products, or shipping? Your administrator
              is here to help.
            </p>
          </div>
          <button className="secondary" onClick={() => navigate("Settings")}>
            Workspace details <ArrowUpRight size={15} />
          </button>
        </div>
      </>
    );
  else if (["Credit Requests", "Payment Verification"].includes(page))
    content = requests;
  else if (["My Orders", "Fulfillment"].includes(page)) content = orders;
  else if (page === "My Credits")
    content = (
      <>
        {profile&&accountControls&&<details className="panel padded"><summary>Account statement & balance age</summary><AccountStatement account={profile} requests={rows('credit_requests')} balances={rows('credit_balances')} manualCents={rows('seller_billing').find(billing=>billing.seller_id===profile.id)?.manual_cents||0} productName={productName}/></details>}
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input
              placeholder="Search your credits…"
              aria-label="Search your credits"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        {!balanceRows.length ? (
          <div className="panel">
            <Empty icon={Coins} title="Build your product portfolio">
              Approved product credits will appear here. Credits never expire.
            </Empty>
          </div>
        ) : (
          <div className="credit-grid">
            {balanceRows
              .filter((b) =>
                productName(b.variant_id)
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((b) => (
                <div className="panel credit-card" key={b.variant_id}>
                  <Package />
                  <h3>{productName(b.variant_id)}</h3>
                  <p>
                    {money(variant(b.variant_id)?.wholesale_cents || 0)} per
                    credit
                  </p>
                  <div className="credit-numbers">
                    <span>
                      <strong>{b.available}</strong>Available
                    </span>
                    <span>
                      <strong>{b.reserved}</strong>Reserved
                    </span>
                    <span>
                      <strong>{b.consumed}</strong>Used
                    </span>
                  </div>
                  <div className="button-row">
                    <button
                      className="secondary"
                      onClick={() => requestCredits(variant(b.variant_id)!)}
                    >
                      Request more
                    </button>
                    <button
                      className="primary"
                      disabled={!b.available}
                      onClick={() => navigate("Submit Shipping Label")}
                    >
                      Submit label
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </>
    );
  else if (page === "Depop Tools")
    content = null;
  else if (page === "Submit Shipping Label")
    content = (
      <><div className="working-account" role="note"><strong>Uploading as {profile?.name||profile?.email||'your account'}</strong><span>{admin?'Administrator':'Seller'}</span></div><details className="shipping-quick-help"><summary>Quick shipping tips</summary><ul><li>Select each bundle item before continuing to quantities.</li><li>Use a file or a label link; either works by itself.</li><li>Uncredited submissions use your permission and leave product credits unchanged.</li><li>Review this account, the items and quantities before submitting.</li></ul></details><FulfillmentForm
        key={(session?.user.id||"anonymous")+(sharedReadyId || "regular")}
        accountId={session?.user.id||""}
        images={rows("product_images").map(image=>({...image,url:assetUrls[image.path]}))}
        initialMarketplace={sharedReadyId?"Vinted":undefined}
        initialLabels={matchedLabels}
        onSavingChange={setBusy}
        onProgressChange={setShippingProgress}
        openDepopTools={() => navigate("Depop Tools")}
        balances={balanceRows}
        products={rows("products")}
        catalogCodes={rows("product_catalog_codes")}
        allowUncredited={profile?.allow_uncredited_items === true}
        variants={rows("product_variants")}
        productName={productName}
        onSubmit={async (p) => {
          if (accountId.current !== session?.user.id) throw new Error("The active account changed. Review this request before submitting.");
          const expectedAccount = accountId.current;
          p.items?.length > 1 ? await (async()=>{const {data,error}=await db!.rpc("submit_fulfillment_bundle",{payload:p});if(error)throw new Error(error.code==="PGRST202"?"Bundle shipping needs the one-time database update. Ask your administrator to activate bundle support.":error.message);return data;})() : await command("submit_fulfillment", p);
          if (accountId.current !== expectedAccount) return;
          setNotice("Fulfillment submitted. Updating your orders…");
          setMatchedLabels([]);
          navigate("My Orders");
          await reload(true);
        }}
      /></>
    );
  else if (page === "Inventory")
    content = (
      <div className="panel">
        <div className="panel-heading">
          <h3>Physical stock & commitments</h3>
          <p>
            Use Adjust stock to add or remove units, or Set stock to enter the
            exact physical count. Stock cannot fall below committed units.
          </p>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product / SKU</th>
                <th>On hand</th>
                <th>Committed</th>
                <th>Reserved</th>
                <th>Shipped</th>
                <th>Uncommitted</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows("product_variants").map((v) => (
                <tr key={v.id}>
                  <td>
                    <strong>{productName(v.id)}</strong>
                    <small>{v.sku}</small>
                  </td>
                  <td>{v.track_stock===false?"∞ · not tracked":v.stock}</td>
                  <td>{v.committed}</td>
                  <td>
                    {rows("credit_balances")
                      .filter((b) => b.variant_id === v.id)
                      .reduce((s, b) => s + b.reserved, 0) + rows("fulfillment_items").filter((i) => i.variant_id === v.id && i.uncredited && rows("fulfillment_requests").some((o) => o.id === i.request_id && !o.deleted_at && ["pending_review", "accepted", "packaging"].includes(o.status))).reduce((sum, i) => sum + i.quantity, 0)}
                  </td>
                  <td>{v.shipped}</td>
                  <td>{v.track_stock===false?"∞":v.stock - v.committed}</td>
                  <td>
                    <div className="table-actions">
                      <button disabled={v.track_stock===false} onClick={() => adjustment(v)}>
                        Adjust stock
                      </button>
                      <button
                        disabled={!orderManagement}
                        onClick={() => setModal(<Modal title="Stock tracking" close={()=>setModal(null)}><StockTrackingEditor variant={v} onSave={(enabled,stock)=>void run(async()=>{const {error}=await db!.rpc('configure_stock_tracking',{variant_id:v.id,enabled,physical_stock:enabled?stock:null});if(error)throw error;},'Stock setting updated.')} /></Modal>)}
                      >
                        Stock tracking
                      </button>
                      <button onClick={() => editVariant(v)}>
                        Edit variant
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows("product_variants").length && (
          <Empty title="Add your first product variant">
            Inventory is tracked independently for each variant.
          </Empty>
        )}
      </div>
    );
  else if (page === "Sellers")
    content = (
      <div className="panel">
        <div className="panel-heading">
          <h3>People in your private beta</h3>
          {!autoApprovalControls && (
            <p className="muted">
              Auto-approval needs the auto-approval database update.
            </p>
          )}
          {!accountControls && (
            <p className="muted">
              Optional reasons and balance editing need the account-controls
              database update.
            </p>
          )}
          <button className="primary" onClick={invite}>
            <Plus size={16} />
            Invite seller
          </button>
        </div>
        {profile && typeof profile.payment_terms !== "string" && (
          <div className="info">
            Pay-upfront remains active. Install the payment-terms database
            update before enabling pay-later permissions.
          </div>
        )}
        {rows("profiles")
          .filter((p) => p.role === "seller" && !p.removed_at && (showSuspendedSellers || !p.suspended))
          .sort((a, b) => Number(!!a.suspended) - Number(!!b.suspended))
          .map((p) => (
            <div className="seller-row" key={p.id}>
              <div>
                <strong>{p.name || p.email}</strong>
                <p>{p.email}</p>
                <Badge value={p.suspended ? "suspended" : "active"} />
                <p>
                  {p.payment_terms === "pay_later"
                    ? "Pay later permitted"
                    : "Pay upfront required"}{" "}
                  · {money(sellerOutstanding(p.id))} outstanding
                </p>
                <small>
                  {p.auto_approve_credits
                    ? "Automatic approval on for new requests"
                    : "Manual credit approval"}
                </small>
                <small>{p.allow_uncredited_items ? "Uncredited shipping allowed · no credits charged" : "Uncredited shipping disabled"}</small>
              </div>
              <div className="button-row">
                <button className="secondary" onClick={()=>accountAccess(p)}>Account access</button>
                <button className="secondary" onClick={()=>setModal(<Modal title="Edit seller name" close={()=>setModal(null)}><SellerNameEditor seller={p} onSave={async name=>{
                  const expectedAccount=accountId.current;
                  const {data:saved,error}=await db!.rpc('rename_seller',{seller_id:p.id,display_name:name,expected_name:p.name||''});
                  if(error)throw error;
                  if(accountId.current!==expectedAccount)return;
                  setData(current=>({...current,profiles:(current.profiles||[]).map(person=>person.id===saved.id?{...person,name:saved.name}:person)}));
                  setModal(null);setNotice('Seller name updated throughout GPOP.');
                }}/></Modal>)}>Edit name</button>
                <button className="secondary" disabled={!accountControls} onClick={()=>setModal(<Modal title="Account statement" close={()=>setModal(null)}><AccountStatement account={p} requests={rows('credit_requests')} balances={rows('credit_balances')} manualCents={rows('seller_billing').find(billing=>billing.seller_id===p.id)?.manual_cents||0} productName={productName}/></Modal>)}>Account statement</button>
                <button
                  className="secondary"
                  disabled={!accountControls}
                  onClick={() => changeOutstanding(p)}
                >
                  Change balance
                </button>
                <button
                  className="secondary"
                  disabled={!autoApprovalControls}
                  onClick={() => automaticApproval(p)}
                >
                  Auto-approve credits
                </button>
                <button
                  className="secondary"
                  disabled={typeof p.allow_uncredited_items !== "boolean"}
                  aria-pressed={p.allow_uncredited_items === true}
                  onClick={() => confirmAction(
                    p.allow_uncredited_items ? "Turn off uncredited items?" : "Allow uncredited items?",
                    "set_uncredited_permission",
                    { seller_id: p.id, enabled: !p.allow_uncredited_items },
                  )}
                >
                  Uncredited items: {p.allow_uncredited_items ? "On" : "Off"}
                </button>
                <button
                  className="secondary"
                  disabled={typeof p.payment_terms !== "string"}
                  title={
                    typeof p.payment_terms !== "string"
                      ? "Apply the payment-terms database update first"
                      : undefined
                  }
                  onClick={() =>
                    setModal(
                      <Modal
                        title="Seller payment permission"
                        close={() => setModal(null)}
                      >
                        <SellerPaymentTerms
                          seller={p}
                          onSave={(payload) =>
                            void act(
                              "set_seller_terms",
                              payload,
                              "Payment permission updated.",
                            )
                          }
                        />
                      </Modal>,
                    )
                  }
                >
                  Payment terms
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    setModal(
                      <Modal
                        title={`${p.email} · account history`}
                        close={() => setModal(null)}
                      >
                        <h3>Product credits</h3>
                        {rows("credit_balances")
                          .filter((b) => b.seller_id === p.id)
                          .map((b) => (
                            <div className="variant-row" key={b.variant_id}>
                              <div>
                                {productName(b.variant_id)}
                                <small>
                                  {b.available} available · {b.reserved}{" "}
                                  reserved · {b.consumed} used
                                </small>
                              </div>
                              <button
                                className="secondary"
                                onClick={() =>
                                  adjustment(variant(b.variant_id)!, p.id)
                                }
                              >
                                Adjust credits
                              </button>
                            </div>
                          ))}
                        <Field label="Adjust another product">
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value)
                                adjustment(variant(e.target.value)!, p.id);
                            }}
                          >
                            <option value="">Select a product</option>
                            {rows("product_variants").map((v) => (
                              <option key={v.id} value={v.id}>
                                {productName(v.id)}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <h3>Credit requests</h3>
                        {rows("credit_requests")
                          .filter((r) => r.seller_id === p.id)
                          .map((r) => (
                            <div className="variant-row" key={r.id}>
                              <span>
                                {productName(r.variant_id)} × {r.quantity}
                              </span>
                              <Badge value={r.status} />
                            </div>
                          ))}
                        <h3>Fulfillment history</h3>
                        {rows("fulfillment_requests")
                          .filter((o) => o.seller_id === p.id)
                          .map((o) => (
                            <button
                              className="asset"
                              key={o.id}
                              onClick={() => viewOrder(o)}
                            >
                              {o.reference}
                              <Badge value={o.status} />
                            </button>
                          ))}
                      </Modal>,
                    )
                  }
                >
                  View history
                </button>
                {sellerRemovalReady?<button onClick={()=>setModal(<Modal title="Remove seller?" close={()=>setModal(null)}><p>Remove {p.name||p.email} from GPOP? Their access and invitations will be revoked, and their suspension history will be permanently cleared. Orders, payments and credits remain privately in your admin records.</p><div className="form-actions"><button className="secondary" onClick={()=>setModal(null)}>Go back</button><button className="primary" disabled={busy} onClick={()=>void run(async()=>{const {error}=await db!.rpc('remove_seller',{seller_id:p.id});if(error)throw error;},'Seller removed.')}>Remove seller</button></div></Modal>)}>Remove seller</button>:<button onClick={()=>confirmAction(p.suspended?'Restore seller access?':'Suspend seller access?','suspend_seller',{id:p.id,suspended:!p.suspended},true)}>{p.suspended?'Restore seller access':'Suspend seller access'}</button>}
              </div>
            </div>
          ))}
        {suspendedSellerCount > 0 && (
          <div className="panel-heading">
            <button
              aria-expanded={showSuspendedSellers}
              onClick={() => setShowSuspendedSellers((visible) => !visible)}
            >
              {showSuspendedSellers
                ? "Hide suspended sellers"
                : `Show suspended sellers (${suspendedSellerCount})`}
            </button>
          </div>
        )}
        <h3 className="inset-title">Administrators</h3>
        {rows('profiles').filter(p=>p.role==='admin'&&!p.removed_at).map(p=><div className="seller-row" key={p.id}><div><strong>{p.name||p.email}</strong><p>{p.email}</p><Badge value="admin"/></div><button className="secondary" onClick={()=>accountAccess(p)}>Account access</button></div>)}
        <h3 className="inset-title">Invitations</h3>
        {rows("invitations").map((i) => (
          <div className="seller-row" key={i.id}>
            <span>
              {i.email}
              <small>Expires {new Date(i.expires_at).toLocaleString()}</small>
            </span>
            <Badge
              value={
                i.accepted_at
                  ? "accepted"
                  : new Date(i.expires_at) < new Date()
                    ? "expired"
                    : "pending"
              }
            />
          </div>
        ))}
        {!rows("profiles").some((p) => p.role === "seller") && (
          <Empty icon={Users} title="Your team starts with an invitation">
            Invite your first seller to join the private beta.
          </Empty>
        )}
      </div>
    );
  else if (page === "Reports" && admin) content=<ReportsPage orders={rows("fulfillment_requests")} items={rows("fulfillment_items")} people={rows("profiles")} productName={productName}/>;
  else if (page === "Settings")
    content = (
      <div className="settings-grid">
        <AppearanceSettings />
        <ComfortSettings />
        <AccessibilitySettings />
        <OverviewSettings admin={admin} value={overviewLayout.value} onChange={overviewLayout.update}/>
        <WhatsNew />
        <InstallSettings />
        <NavigationSettings pages={nav.map(([route])=>route)} value={bookmarks} defaults={defaultBookmarks} onChange={setBookmarks}/>
        {!admin && <ShortcutSharing key={session?.user.id} />}
        {import.meta.env.DEV && admin && <LabelStorageCheck />}
        <section className="panel padded">
          <h3>Profile</h3>
          <p className="muted">
            {profile?.email || "Connect Supabase to activate your workspace."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("save_profile", {
                name: new FormData(e.currentTarget).get("name"),
              });
            }}
          >
            <Field label="Display name">
              <input
                name="name"
                defaultValue={profile?.name || ""}
                maxLength={160}
              />
            </Field>
            <button className="primary" disabled={!session}>
              Save profile
            </button>
          </form>
          <h3 className="spaced">Password</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const password = new FormData(e.currentTarget).get(
                "password",
              ) as string;
              void run(async () => {
                const { error: err } = await db!.auth.updateUser({ password });
                if (err) throw err;
              }, "Password updated.");
            }}
          >
            <Field label="New password">
              <input
                name="password"
                type="password"
                minLength={12}
                required
                autoComplete="new-password"
              />
            </Field>
            <button className="secondary" disabled={!session}>
              Update password
            </button>
          </form>
        </section>
        <section className="panel padded">
          <h3>Workspace details</h3>
          {admin && (
            <div className="info">
              <strong>Data housekeeping</strong>
              <p>
                When enabled by the database update, cleanup runs at most once
                daily while an administrator uses the app. Read notifications
                are removed after 30 days; unread notifications and unused
                expired invitations after 90 days. Orders, payments, credit and
                stock history remain recorded. Activity ledgers load only the
                latest 100 records.
              </p>
            </div>
          )}
          {!admin && (
            <div className="info">
              <strong>
                {profile?.payment_terms === "pay_later"
                  ? "Pay later permitted"
                  : "Pay upfront required"}
              </strong>
              <br />
              {profile?.payment_terms === "pay_later"
                ? "Your administrator can approve product credits before payment. Each request still requires approval, and approved unpaid purchases remain due."
                : "Pay outside the app first. Your administrator verifies payment and approves the credits."}
            </div>
          )}
          <p className="muted">
            Payments happen outside GPOP Fulfillment. Contact the person who
            invited you for payment or order support.
          </p>
          {admin ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(
                  "save_settings",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
              }}
            >
              <Field label="Payment instructions shown to sellers">
                <textarea
                  name="payment_instructions"
                  defaultValue={rows("settings")[0]?.payment_instructions}
                  required
                />
              </Field>
              <Field label="Invitation expiration (hours)">
                <input
                  name="invitation_hours"
                  type="number"
                  min="1"
                  max="168"
                  defaultValue={rows("settings")[0]?.invitation_hours || 24}
                  required
                />
              </Field>
              <button className="primary">Save workspace settings</button>
            </form>
          ) : (
            <div className="info">
              {rows("settings")[0]?.payment_instructions ||
                "Your payment instructions will appear after connection."}
            </div>
          )}
          <div className="security-note">
            <ShieldCheck size={20} />
            <p>
              Product credits never expire. Private shipping labels use expiring
              download links.
            </p>
          </div>
        </section>
      </div>
    );
  else
    content = (
      <div className="panel">
        <div className="panel-heading">
          <h3>Notifications & account activity</h3>
        </div>
        {rows("notifications")
          .slice()
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((n) => (
            <div className="notification-row" key={n.id}>
              <span className={n.read_at ? "read-dot" : "activity-dot"} />
              <div>
                <p>{n.message}</p>
                <small>{new Date(n.created_at).toLocaleString()}</small>
              </div>
              {!n.read_at && (
                <button
                  onClick={() =>
                    void act(
                      "read_notification",
                      { id: n.id },
                      "Marked as read",
                    )
                  }
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        {!rows("notifications").length && (
          <Empty icon={Bell} title="You're all caught up">
            Notifications will appear as your business gets moving.
          </Empty>
        )}
        <p className="muted">
          Activity ledgers show the latest 100 records each. Older financial and
          stock records are retained.
        </p>
        <h3 className="inset-title">Credit ledger</h3>
        {rows("credit_ledger")
          .slice()
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((l) => (
            <div className="ledger-row" key={l.id}>
              <span>
                <strong>
                  {status(l.event)} · {productName(l.variant_id)}
                </strong>
                <small>
                  {l.reason} · {date(l.created_at)}
                </small>
              </span>
              <span>
                Available {l.available_delta > 0 ? "+" : ""}
                {l.available_delta} · Reserved {l.reserved_delta} · Used{" "}
                {l.consumed_delta}
              </span>
            </div>
          ))}
        {admin && (
          <>
            <AuditHistory initial={rows("administrator_audit_logs")} people={rows("profiles")}/>
            <h3 className="inset-title">Inventory ledger</h3>
            {rows("inventory_ledger").map((l) => (
              <div className="ledger-row" key={l.id}>
                <span>
                  {productName(l.variant_id)} · {l.reason}
                  <small>{date(l.created_at)}</small>
                </span>
                <span>
                  Stock {l.stock_delta} · Commitment {l.commitment_delta}
                </span>
              </div>
            ))}
          </>
        )}
      </div>
    );
  if (configured && !session && !loading)
    return <Auth onError={setError} error={error} />;
  if (recovery && session)
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <h2>Set your password</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const password = new FormData(e.currentTarget).get(
                "password",
              ) as string;
              void run(async () => {
                const { error: err } = await db!.auth.updateUser({
                  password,
                  data: { needs_password: false },
                });
                if (err) throw err;
                setRecovery(false);
              });
            }}
          >
            <Field label="Password (at least 12 characters)">
              <input
                name="password"
                type="password"
                minLength={12}
                required
                autoComplete="new-password"
              />
            </Field>
            <button className="primary full">Save password</button>
          </form>
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    );
  const mobileTabs=bookmarks.flatMap(route=>{const entry=nav.find(([name])=>name===route);return entry?[[entry[0],shortNavLabel(entry[0]),entry[1]] as const]:[];});
  const descriptions: Record<string, string> = {
    Dashboard: "Everything you need to keep your business moving.",
    Overview: "A clear view of your private marketplace.",
    "Browse Products":
      "Discover your next bestseller. We take care of the rest.",
    Products: "Curate the catalog your sellers will love.",
    "My Credits": "Your products. Your credits. Ready when you are.",
    "Credit Requests": "A clear view of your product credit requests.",
    "Submit Shipping Label": "You made the sale. Let’s get it on its way.",
    "Depop Tools": "Match sales to shipping labels and prepare box labels.",
    "My Orders": "Follow every order from label to doorstep.",
    Inventory: "Keep every unit and commitment accounted for.",
    "Payment Verification":
      "Verify funds received, then approve product credits.",
  };
  return (
    <div className={`app ${admin&&overviewLayout.value.attentionOnly&&['Overview','Dashboard'].includes(page)?'attention-dashboard':''}`}>
      {mobile && (
        <div className="navigation-backdrop" onClick={closeNavigation} aria-hidden="true" />
      )}
      <aside id="workspace-navigation" className={`sidebar ${mobile ? "open" : ""}`}>
        <button className="navigation-close" onClick={closeNavigation} aria-label="Close navigation">
          <X size={22} />
        </button>
        <button
          className="brand"
          aria-label="GPOP Fulfillment home"
          onClick={() => navigate(admin ? "Overview" : "Dashboard")}
        >
          <Brand />
        </button>
        <button type="button" className="workspace-switch" aria-label="Switch account" disabled={busy || loading} onClick={openAccounts}>
          <div className="workspace-icon">
            <ShoppingBag size={18} />
          </div>
          <span>
            {admin ? "Admin workspace" : "Seller workspace"}
            <small>PRIVATE BETA</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="sidebar-conveniences"><button type="button" className="secondary" disabled={busy||loading||!!modal||!profile||!!profile.suspended} onClick={openWorkspaceSearch}><Search size={16}/> Search workspace</button><button type="button" className="secondary" disabled={busy||loading||!!modal||!profile} onClick={openRecentPages}><History size={16}/> Recent pages</button></div>
        <p className="nav-label">{admin ? "ADMINISTRATION" : "WORKSPACE"}</p>
        <nav>
          {nav.map(([label, Icon]) => (
            <button
              className={page === label ? "active" : ""}
              key={label}
              onClick={() => navigate(label)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {label === "My Orders" && outstanding.length > 0 && (
                <span className="nav-count">{outstanding.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="partner-card">
            <div className="partner-symbol">
              <ShieldCheck size={22} />
            </div>
            <strong>Built for your next chapter.</strong>
            <p>You sell. We handle the rest.</p>
            <button onClick={() => navigate("Settings")}>
              Your fulfillment partner <ArrowUpRight size={13} />
            </button>
          </div>
          <button className="user" onClick={() => navigate("Settings")}>
            <span className="avatar">
              {(profile?.name || profile?.email || "RW")
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <span>
              {profile?.name || "Your workspace"}
              <small>{admin ? "Administrator" : "Seller account"}</small>
            </span>
            <Settings size={16} />
          </button>
          {session && (
            <button className="signout" disabled={busy || loading} onClick={() => void run(signOutCurrentAccount, "Signed out of this account.")}>
              <LogOut size={14} />
              Sign out
            </button>
          )}
        </div>
      </aside>
      <div className="main-wrap" inert={mobile}>
        <header className="topbar">
          <button
            className="mobile-menu"
            ref={menuButton}
            aria-label="Open navigation"
            aria-controls="workspace-navigation"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <div className="breadcrumbs">
            <span className="breadcrumb-root">Workspace</span><ChevronRight size={13} />
            <span>{page}</span>
          </div>
          <div className="topbar-right">
            <button type="button" className="workspace-search-trigger" aria-label="Search workspace" disabled={busy||loading||!!modal||!profile||!!profile.suspended} onClick={openWorkspaceSearch}><Search size={20}/></button>
            {refreshing && !loading && <span className="refresh-status" role="status"><span className="spinner" aria-hidden="true"/><span>Updating…</span></span>}
            <ThemeToggle />
            <span className="beta-pill">
              <span />
              Private beta
            </span>
            <button
              className="bell"
              aria-label={`${unread} unread notifications`}
              onClick={() => navigate(admin ? "Activity Logs" : "Activity")}
            >
              <Bell size={19} />
              {unread > 0 && <i />}
            </button>
            <button type="button" className="avatar small-avatar account-trigger" aria-label="Switch account" title="Switch account" disabled={busy || loading} onClick={openAccounts}>
              {(profile?.name || "RW").slice(0, 2).toUpperCase()}
            </button>
          </div>
        </header>
        <nav className="mobile-tabs" aria-label="Quick navigation" style={{gridTemplateColumns:`repeat(${mobileTabs.length}, minmax(0, 1fr))`}}>
          {mobileTabs.map(([route, label, Icon]) => (
            <button
              key={route}
              aria-current={page === route ? "page" : undefined}
              onClick={() => navigate(route)}
            >
              <Icon size={21} aria-hidden="true" />
              <span className="mobile-tab-label">{label}</span>
            </button>
          ))}
        </nav>
        {comfort.oneHand&&profile&&!profile.suspended&&!modal&&!mobile&&!["Submit Shipping Label","Depop Tools"].includes(page)&&<div className="reachable-actions" aria-label="Phone shortcuts"><button type="button" disabled={busy||loading} onClick={openWorkspaceSearch}><Search size={18}/> Search</button><button type="button" disabled={busy||loading} onClick={openRecentPages}><History size={18}/> Recent</button><button type="button" onClick={()=>window.scrollTo({top:0,left:0,behavior:'instant'})}>↑ Top</button></div>}
        <main>
          {!loading && profile && !profile.suspended && <SharedLabelReceiver key={session?.user.id} userId={session.user.id} onReady={(file,id)=>{setMatchedLabels([file]);setSharedReadyId(id);setNotice("Shared label attached. Select your item, review the label and submit.");navigate("Submit Shipping Label");}} />}
          <div className="page-heading">
            <div>
              <div className="page-eyebrow">
                {admin ? "ADMINISTRATOR WORKSPACE" : "SELLER WORKSPACE"}
              </div>
              <h1>
                {page === "Dashboard"
                  ? `Welcome${profile?.name ? ", " + profile.name.split(" ")[0] : " to GPOP Fulfillment"}`
                  : page}
              </h1>
              <p>
                {descriptions[page] || "Your business, organized in one place."}
              </p>
            </div>
            {page === "Products" ? (
              <button className="primary" onClick={() => editProduct()}>
                <Plus size={17} />
                Add product
              </button>
            ) : page !== (admin ? "Fulfillment" : "Submit Shipping Label") ? (
              <button
                className="primary"
                onClick={() =>
                  navigate(admin ? "Fulfillment" : "Submit Shipping Label")
                }
              >
                <Plus size={17} />
                {admin ? "View fulfillment" : "Submit a label"}
              </button>
            ) : null}
          </div>
          {!configured && (
            <div className="setup-banner">
              <ShieldCheck size={20} />
              <div>
                <strong>Connect your workspace to get started</strong>
                <span>
                  Your data stays in your Supabase project. Add its URL and
                  public key to activate accounts, products, and orders.
                </span>
              </div>
              <button
                onClick={() =>
                  setModal(
                    <Modal
                      title="Activate your private workspace"
                      close={() => setModal(null)}
                    >
                      <ol className="setup-list">
                        <li>Create a free Supabase project at supabase.com.</li>
                        <li>
                          Follow the included README to apply the database
                          migration and deploy the invitation function.
                        </li>
                        <li>
                          Add your Project URL and publishable key to the
                          application’s environment settings.
                        </li>
                        <li>
                          Create your administrator account using the setup
                          guide, then invite your sellers.
                        </li>
                      </ol>
                      <p className="muted">
                        No demo orders or balances are created. Your workspace
                        begins with your real business data.
                      </p>
                    </Modal>,
                  )
                }
              >
                Setup guide <ArrowUpRight size={15} />
              </button>
            </div>
          )}
          {toolsOpened && (
            <div hidden={page !== "Depop Tools"}>
              <DepopTools active={page === "Depop Tools"} onOrdersCompleted={()=>reload(true)} items={rows("fulfillment_items")} variants={rows("product_variants")} products={rows("products")} catalogCodes={rows("product_catalog_codes")} onCatalogMerge={async (codes) => {
                const {error} = await db!.rpc("merge_catalog_products", {codes});
                if(error) throw error;
                await reload(true);
                setNotice("Items merged across GPOP. Previous codes remain searchable aliases.");
              }} onCatalogRename={async (changes) => {
                const { data: saved, error } = await db!.rpc("rename_catalog_products", { changes });
                if (error) throw error;
                setData((current) => ({ ...current, products: (current.products || []).map((product) => {
                  const code = (current.product_catalog_codes || []).find((entry) => entry.product_id === product.id)?.code;
                  const name = code && saved.names[code];
                  return name ? { ...product, name, listing_title: name } : product;
                }) }));
                setNotice("Product names saved across GPOP Fulfillment.");
                await reload(true);
                return saved.names;
              }} labels={rows("shipping_labels")} orders={rows("fulfillment_requests")} profiles={rows("profiles")} seller={!admin} onLabels={(files) => {
                setMatchedLabels(files);
                setNotice(`${files.length} prepared label(s) added. Choose the matching product and quantity before submitting.`);
                navigate("Submit Shipping Label");
              }} />
            </div>
          )}
          {loading ? (
            <div className="empty">
              <div className="spinner" />
              <p>Loading your workspace…</p>
            </div>
          ) : (
            content
          )}
          <footer>
            <span>
              © {new Date().getFullYear()} GPOP Fulfillment. A better way to
              sell.
            </span>
            <span>
              <ShieldCheck size={13} />
              Private, by invitation.
            </span>
          </footer>
        </main>
      </div>
      {modal}
      {busy && !refreshAfterSave && (
        <div className="busy-cover" role="status">
          <div className="spinner" />
          {shippingProgress||'Saving securely…'}
        </div>
      )}
      {error && (
        <div className="toast error" role="alert">
          {error}
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          {notice}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function Profit({ cost, resale }: { cost: number; resale: number }) {
  const [values, setValues] = useState([resale / 100, 0, 0, 0]);
  const profit = netProfit(
    values[0] * 100,
    cost,
    values[1] * 100,
    values[2] * 100,
    values[3] * 100,
  );
  return (
    <section className="calculator">
      <h3>Make the numbers work for you.</h3>
      <div className="calculator-fields">
        {[
          "Selling price ($)",
          "Marketplace fees ($)",
          "Shipping label ($)",
          "Other expenses ($)",
        ].map((label, i) => (
          <Field key={label} label={label}>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values[i]}
              onChange={(e) =>
                setValues((v) =>
                  v.map((x, j) => (j === i ? Number(e.target.value) : x)),
                )
              }
            />
          </Field>
        ))}
      </div>
      <div className="total">
        Estimated net profit <strong>{money(profit)}</strong>
      </div>
      <small>Estimates only. Profits are not guaranteed.</small>
    </section>
  );
}

export function FulfillmentForm({
  accountId,
  images,
  initialLabels,
  initialMarketplace,
  onSavingChange,
  onProgressChange,
  openDepopTools,
  balances,
  products,
  catalogCodes,
  allowUncredited,
  variants,
  productName,
  onSubmit,
}: {
  accountId: string;
  images: Row[];
  initialLabels: File[];
  initialMarketplace?: string;
  onSavingChange: (saving: boolean) => void;
  onProgressChange?: (message:string)=>void;
  openDepopTools: () => void;
  balances: Row[];
  products: Row[];
  catalogCodes: Row[];
  allowUncredited: boolean;
  variants: Row[];
  productName: (id: string) => string;
  onSubmit: (p: Row) => Promise<void>;
}) {
  const online=useOnline();
  const [preferences,setPreferences]=useState(()=>readShippingPreferences(accountId));
  const [choiceScope,setChoiceScope]=useState('all'),[presetName,setPresetName]=useState(''),[uploadStates,setUploadStates]=useState<UploadState[]>([]);
  useEffect(()=>writeShippingPreferences(accountId,preferences),[accountId,preferences]);
  const [labelLinkBusy,setLabelLinkBusy]=useState(false);
  const headingRef=useRef<HTMLHeadingElement>(null), errorRef=useRef<HTMLParagraphElement>(null);
  const previousStep=useRef(1);
  const [step, setStep] = useState(1),
    [vid, setVid] = useState(""),
    [itemSearch, setItemSearch] = useState(""),
    [uncredited, setUncredited] = useState(allowUncredited),
    [quantity, setQuantity] = useState(1),
    [files, setFiles] = useState<File[]>(initialLabels),
    [originalFiles, setOriginalFiles] = useState<File[]>(initialLabels),
    [marketplace, setMarketplace] = useState(initialMarketplace || preferences.marketplace || "Vinted"),
    [orderId, setOrderId] = useState(""),
    [notes, setNotes] = useState(""),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false),
    [previews, setPreviews] = useState<string[]>([]);
  useEffect(()=>{if(previousStep.current!==step){previousStep.current=step;headingRef.current?.focus({preventScroll:true});headingRef.current?.scrollIntoView({block:"start",behavior:"instant"});}},[step]);
  useEffect(()=>{if(error){errorRef.current?.focus({preventScroll:true});errorRef.current?.scrollIntoView({block:"nearest",behavior:"instant"});}},[error]);
  useEffect(() => { onSavingChange(saving || labelLinkBusy); return () => onSavingChange(false); }, [saving, labelLinkBusy, onSavingChange]);
  useEffect(()=>{if(labelLinkBusy)onProgressChange?.('Importing PDF from link...');return()=>onProgressChange?.('');},[labelLinkBusy,onProgressChange]);
  const key = useRef<string>(crypto.randomUUID()),
    paths = useRef<UploadedLabel[]>([]);
  const [bundleItems,setBundleItems]=useState<{key:string;vid:string;quantity:number;search:string}[]>([]);
  const updateBundle=(id:string,change:Partial<{vid:string;quantity:number;search:string}>)=>{setBundleItems(current=>current.map(item=>item.key===id?{...item,...change}:item));key.current=crypto.randomUUID();};
  const bundleChoices=shippingChoices(products,variants,balances,catalogCodes,uncredited,"");
  const bundleValid=(checkQuantity:boolean)=>bundleItems.every(item=>{const choice=bundleChoices.find(c=>c.id===item.vid);return !!choice&&choice.available>0&&(!checkQuantity||(positiveInteger(item.quantity)&&item.quantity<=choice.available));}) && new Set([vid,...bundleItems.map(i=>i.vid)]).size===bundleItems.length+1;
  const selectedVariant = variants.find((v) => v.id === vid);
  const selectedProduct = products.find((p) => p.id === (selectedVariant?.product_id || vid));
  const available = uncredited
    ? selectedVariant && selectedVariant.track_stock!==false ? selectedVariant.stock - selectedVariant.committed : 100000
    : balances.find((b) => b.variant_id === vid)?.available || 0;
  const allChoices = shippingChoices(products, variants, balances, catalogCodes, uncredited, "");
  const choices = shippingChoices(products, variants, balances, catalogCodes, uncredited, itemSearch).filter(choice=>choiceScope==='all'||(choiceScope==='favorites'?preferences.favorites:preferences.recent).includes(choice.id));
  if(choiceScope==='recent')choices.sort((a,b)=>preferences.recent.indexOf(a.id)-preferences.recent.indexOf(b.id));
  const chooseItem=(id:string)=>{setVid(id);setQuantity(1);key.current=crypto.randomUUID();if(id)setPreferences(current=>rememberShippingItem(current,id));};
  const photoFor=(id:string)=>{const variant=variants.find(variant=>variant.id===id);return images.find(image=>image.product_id===(variant?.product_id||id))?.url;};
  const applyPreset=(id:string)=>{
    const preset=preferences.presets.find(preset=>preset.id===id);if(!preset)return;
    const allowed=shippingChoices(products,variants,balances,catalogCodes,preset.uncredited,'');
    if(preset.uncredited&&!allowUncredited||preset.items.some(item=>!allowed.some(choice=>choice.id===item.vid&&choice.available>=item.quantity))){setError('This saved bundle needs review. A product, stock level, credit balance or permission has changed.');return;}
    setUncredited(preset.uncredited);setVid(preset.items[0].vid);setQuantity(preset.items[0].quantity);setBundleItems(preset.items.slice(1).map(item=>({...item,key:crypto.randomUUID(),search:''})));key.current=crypto.randomUUID();setError('');
  };
  const selectedChoice = allChoices.find((choice) => choice.id === vid);
  const selectedName = selectedChoice?.name || productName(vid);
  const selectionValid = !!selectedProduct && !selectedProduct.archived && (!uncredited || allowUncredited);
  const draftKey=`shipping:${accountId}`;
  const [recoverableDraft,setRecoverableDraft]=useState<{savedAt:number;value:ShippingDraft}|null>(null),[draftSavedAt,setDraftSavedAt]=useState(''),[draftWarning,setDraftWarning]=useState('');
  const submitted=useRef(false),dirty=!!(vid||bundleItems.length||files.length||orderId||notes);
  const latestDraft=useRef<ShippingDraft>(null!);
  latestDraft.current={vid,quantity,uncredited,bundleItems,files,originalFiles,marketplace,orderId,notes,idempotencyKey:key.current,uploaded:paths.current};
  const dirtyRef=useRef(dirty);dirtyRef.current=dirty;
  useEffect(()=>{let active=true;void readDraft<ShippingDraft>(draftKey).then(draft=>{if(active&&draft&&validShippingDraft(draft.value))setRecoverableDraft(draft);}).catch(()=>{});return()=>{active=false;};},[draftKey]);
  useEffect(()=>{
    if(!dirty||recoverableDraft||submitted.current)return;
    const timer=setTimeout(()=>{void writeDraft(draftKey,latestDraft.current).then(()=>setDraftSavedAt(new Date().toLocaleTimeString())).catch(()=>setDraftWarning('This device could not save your label draft. Keep this page open until you submit.'));},500);
    return()=>clearTimeout(timer);
  },[vid,quantity,uncredited,bundleItems,files,originalFiles,marketplace,orderId,notes,uploadStates,recoverableDraft,dirty,draftKey]);
  useEffect(()=>()=>{if(dirtyRef.current&&!submitted.current)void writeDraft(draftKey,latestDraft.current).catch(()=>{});},[draftKey]);
  useEffect(()=>{if(!dirty)return;const leave=(event:BeforeUnloadEvent)=>{if(!submitted.current){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',leave);return()=>window.removeEventListener('beforeunload',leave);},[dirty]);
  const restoreDraft=()=>{
    const draft=recoverableDraft?.value;if(!draft)return;
    setVid(draft.vid);setQuantity(draft.quantity);setUncredited(draft.uncredited&&allowUncredited);setBundleItems(draft.bundleItems);setFiles(draft.files);setOriginalFiles(draft.originalFiles);setMarketplace(draft.marketplace);setOrderId(draft.orderId);setNotes(draft.notes);key.current=draft.idempotencyKey;paths.current=draft.uploaded;setRecoverableDraft(null);setStep(1);setError('');
  };
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  const pick = (fs: File[]) => {
    if (!fs.length || fs.length > 10 || !fs.every(validLabel)) {
      setError("Choose 1–10 PDF, PNG, or JPG files, up to 10 MB each.");
      return;
    }
    paths.current = [];
    key.current = crypto.randomUUID();
    setFiles(fs);
    setOriginalFiles(fs);
    setError("");
  };
  const next = () => {
    if(labelLinkBusy)return;
    setError("");
    if (step === 1 && (!vid || !selectionValid || available < 1 || !bundleValid(false))) {
      setError(uncredited ? "Choose an available product for uncredited shipping." : "Choose a product with available credits.");
      return;
    }
    if (step === 2 && (!positiveInteger(quantity) || quantity > available || !bundleValid(true))) {
      setError(uncredited ? "Enter a whole quantity within the available stock (maximum 100,000)." : "Enter a whole quantity within your available credits.");
      return;
    }
    if (step === 3 && !files.length) {
      setError("Choose a label file or import a PDF from a link before continuing.");
      return;
    }
    if (step === 4 && !marketplace.trim()) {
      setError("Enter a marketplace.");
      return;
    }
    setStep(step + 1);
  };
  const submit = async () => {
    if (saving || labelLinkBusy) return;
    if(!online){setError("Reconnect to the internet before submitting. Your current selections are still here.");return;}
    if (!selectionValid || !positiveInteger(quantity) || quantity > available || !bundleValid(true) || !files.length) {
      setError("Review the selected product, permission, quantity, and labels before submitting.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await uploadShippingLabels(files,paths.current,file=>upload("shipping-labels",file),states=>{
        setUploadStates(states);const index=states.indexOf('uploading');onProgressChange?.(index>=0?`Uploading label ${index+1} of ${files.length}: ${files[index].name}`:'Labels uploaded. Submitting request...');
      });
      setPreferences(current=>({...current,marketplace}));
      submitted.current=true;
      await onSubmit({
        items:[{variant_id:selectedVariant?.id||null,product_id:selectedProduct?.id,quantity,uncredited},...bundleItems.map(item=>{const variant=variants.find(v=>v.id===item.vid);return {variant_id:variant?.id||null,product_id:variant?.product_id||item.vid,quantity:item.quantity,uncredited};})],
        variant_id: selectedVariant?.id || null,
        product_id: selectedProduct?.id,
        uncredited,
        quantity,
        labels: paths.current,
        marketplace,
        marketplace_order_id: orderId,
        notes,
        idempotency_key: key.current,
      });
      await removeDraft(draftKey).catch(()=>{});
    } catch (e) {
      submitted.current=false;
      setError((e as Error).message);
    } finally {
      onProgressChange?.('');
      setSaving(false);
    }
  };
  return (
    <div className="panel fulfillment-form">
      {recoverableDraft&&<section className="info draft-recovery"><strong>Unfinished shipping submission found</strong><p>Saved on this device {new Date(recoverableDraft.savedAt).toLocaleString()}. Restoring replaces the current selections and labels.</p><div className="button-row"><button type="button" onClick={restoreDraft}>Restore shipping draft</button><button type="button" onClick={()=>{setRecoverableDraft(null);void removeDraft(draftKey).catch(()=>{});}}>Discard saved draft</button></div></section>}
      <div className="panel-heading">
        <p>{files.length ? `${files.length} label file(s) ready to review.` : "Preparing Depop orders?"}</p>
        <button type="button" onClick={openDepopTools}>Open Depop Tools</button>
      </div>
      <div className="wizard-steps">
        {[
          "Product",
          "Quantity",
          "Shipping label",
          "Order details",
          "Confirm",
        ].map((s, i) => (
          <div className={step >= i + 1 ? "current" : ""} key={s}>
            <span>{step > i + 1 ? <Check size={14} /> : i + 1}</span>
            <small>{s}</small>
          </div>
        ))}
      </div>
      <div className="wizard-body">
        <span className="eyebrow">STEP {step} OF 5</span>
        <h2 ref={headingRef} tabIndex={-1}>
          {
            [
              "Choose the product you sold",
              "How many units are we shipping?",
              "Add your prepaid shipping label",
              "A few details about the sale",
              "Ready to hand it over?",
            ][step - 1]
          }
        </h2>
        {step === 1 && (
          <>
          <details className="shipping-shortcuts"><summary>Saved item shortcuts</summary><div className="button-row">{[['all','All items'],['favorites','Favorites'],['recent','Recent']].map(([value,label])=><button type="button" key={value} className={choiceScope===value?'primary':'secondary'} onClick={()=>setChoiceScope(value)}>{label}</button>)}</div><p className="muted">Favorites and recent selections stay on this device for your account.</p>{preferences.presets.map(preset=><div className="button-row" key={preset.id}><button type="button" onClick={()=>applyPreset(preset.id)}>Use bundle: {preset.name}</button><button type="button" className="secondary small" onClick={()=>setPreferences(current=>({...current,presets:current.presets.filter(saved=>saved.id!==preset.id)}))}>Remove preset</button></div>)}</details>
          {allowUncredited && <Field label="Fulfillment type">
            <select value={uncredited ? "uncredited" : "credited"} onChange={(e) => {
              setUncredited(e.target.value === "uncredited"); setBundleItems([]); setVid(""); setItemSearch(""); setQuantity(1); key.current = crypto.randomUUID();
            }}>
              <option value="credited">Use product credits</option>
              <option value="uncredited">Uncredited item · no credits charged</option>
            </select>
          </Field>}
          {uncredited && <p className="info">No credits will be reserved or used, and no payment or outstanding balance will be added.</p>}
          <Field label="Search items by code or name">
            <input type="search" value={itemSearch} placeholder="Search codes, names, or SKUs…" onChange={(e) => setItemSearch(e.target.value)} />
          </Field>
          <Field label="Product & variant">
            <select
              value={vid}
              onChange={(e) => {
                chooseItem(e.target.value);
              }}
            >
              <option value="">Select a product</option>
              {selectedChoice && !choices.some((choice) => choice.id === vid) && <option value={selectedChoice.id}>{selectedChoice.name} · selected</option>}
              {choices.map((choice) => <option key={choice.id} value={choice.id} disabled={choice.available < 1}>
                {choice.name} · {uncredited ? choice.stockTracked ? `${choice.available} units available` : "∞" : `${choice.available} credits available`}
              </option>)}
            </select>
          </Field>
          <p className="muted" role="status">{choices.length ? `${choices.length} matching item${choices.length === 1 ? "" : "s"}` : "No matching items. Try another code or name."}{selectedChoice && !choices.some((choice) => choice.id === vid) ? ` Selected: ${selectedName}.` : ""}</p>
          {selectedChoice&&<div className="shipping-selected-item">{photoFor(vid)&&<img src={photoFor(vid)} alt={selectedName}/>}<button type="button" className="secondary small" onClick={()=>setPreferences(current=>({...current,favorites:current.favorites.includes(vid)?current.favorites.filter(id=>id!==vid):[...current.favorites,vid].slice(-100)}))}>{preferences.favorites.includes(vid)?'Remove favorite':'Save favorite'}</button></div>}
          {bundleItems.map((item,index)=><details className="bundle-item" key={item.key} open><summary>Item {index+2} · {bundleChoices.find(choice=>choice.id===item.vid)?.name||'Select an item'}</summary><div className="bundle-item-heading"><button type="button" className="secondary small" aria-label={`Move item ${index+2} earlier`} onClick={()=>{if(index===0){const prior={vid,quantity};setVid(item.vid);setQuantity(item.quantity);setBundleItems(current=>current.map((entry,i)=>i===0?{...entry,...prior}:entry));}else setBundleItems(current=>moveEntry(current,index,index-1));key.current=crypto.randomUUID();}}>Move up</button><button type="button" className="secondary small" aria-label={`Move item ${index+2} later`} disabled={index===bundleItems.length-1} onClick={()=>{setBundleItems(current=>moveEntry(current,index,index+1));key.current=crypto.randomUUID();}}>Move down</button><button type="button" className="secondary small" onClick={()=>{setBundleItems(current=>current.filter(i=>i.key!==item.key));key.current=crypto.randomUUID();}}>Remove item</button></div>{photoFor(item.vid)&&<img className="shipping-item-thumb" src={photoFor(item.vid)} alt={bundleChoices.find(choice=>choice.id===item.vid)?.name||'Selected item'}/>}<Field label={`Search item ${index+2}`}><input type="search" value={item.search} onChange={e=>updateBundle(item.key,{search:e.target.value})} placeholder="Search code or name" /></Field><Field label={`Product & variant for item ${index+2}`}><select value={item.vid} onChange={e=>updateBundle(item.key,{vid:e.target.value,quantity:1})}><option value="">Select another item</option>{bundleChoices.filter(c=>c.id===item.vid||shippingChoices(products,variants,balances,catalogCodes,uncredited,item.search).some(match=>match.id===c.id)).map(c=><option key={c.id} value={c.id} disabled={c.available<1||c.id===vid||bundleItems.some(i=>i.key!==item.key&&i.vid===c.id)}>{c.name}</option>)}</select></Field></details>)}
          </>
        )}
        {step === 1&&vid&&bundleItems.length>0&&<details className="shipping-shortcuts"><summary>Save this bundle for next time</summary><label className="field"><span>Bundle name</span><input value={presetName} onChange={event=>setPresetName(event.target.value)} maxLength={60} placeholder="e.g. Bracelet + necklace"/></label><button type="button" className="secondary" disabled={!presetName.trim()||!selectionValid||!positiveInteger(quantity)||quantity>available||!bundleValid(true)} onClick={()=>{setPreferences(current=>({...current,presets:[...current.presets,{id:crypto.randomUUID(),name:presetName.trim(),uncredited,items:[{vid,quantity},...bundleItems.map(item=>({vid:item.vid,quantity:item.quantity}))]}].slice(-20)}));setPresetName('');}}>Save bundle preset</button></details>}
        {step === 2 && (
          <>
            <Field label={uncredited ? selectedVariant && selectedVariant.track_stock!==false ? `Quantity (${available} units available)` : "Quantity (∞)" : `Quantity (${available} credits available)`}>
              <input
                type="number"
                min="1"
                max={available}
                value={quantity}
                onChange={(e) => {
                  setQuantity(Number(e.target.value));
                  key.current = crypto.randomUUID();
                }}
              />
            </Field>
            <QuantityPresets value={quantity} limit={available} onChange={value=>{setQuantity(value);key.current=crypto.randomUUID();}} label="Quick quantities for item 1"/>
            {bundleItems.map((item,index)=>{const choice=bundleChoices.find(c=>c.id===item.vid);return <div key={item.key}><Field label={`Item ${index+2}: ${choice?.name} (${uncredited && !choice?.stockTracked ? "∞" : `${choice?.available || 0} available`})`}><input type="number" min="1" max={choice?.available||0} value={item.quantity} onChange={e=>updateBundle(item.key,{quantity:Number(e.target.value)})} /></Field><QuantityPresets value={item.quantity} limit={choice?.available||0} onChange={value=>updateBundle(item.key,{quantity:value})} label={`Quick quantities for item ${index+2}`}/></div>;})}
            <p className="muted">
              {uncredited ? "Credits stay unchanged. Tracked stock is reserved until this request is shipped or canceled." : "One credit covers one unit of this specific product."}
            </p>
          </>
        )}
        {step === 3 && (
          <>
            <p className="muted">Choose files or import a Vinted PDF link below. Either option works on its own.</p>
            <label
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if(!labelLinkBusy)pick(Array.from(e.dataTransfer.files));
              }}
            >
              <Upload size={30} />
              <strong>Drop your labels here, or browse files</strong>
              <span>
                PDF, PNG or JPG · Up to 10 MB each · 10 labels maximum
              </span>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                disabled={labelLinkBusy}
                multiple
                onChange={(e) => pick(Array.from(e.target.files || []))}
              />
            </label>
            <LabelLinkImport disabled={saving || files.length >= 10 || !online} onBusyChange={setLabelLinkBusy} onFile={file => {
              if(files.length>=10||!validLabel(file)){setError("Choose up to 10 PDF, PNG, or JPG files, up to 10 MB each.");return;}
              setFiles(current=>[...current,file]);setOriginalFiles(current=>[...current,file]);paths.current=[];key.current=crypto.randomUUID();setError("");
            }} />
            <div className="label-previews">
              {files.map((f, i) => (
                <div key={i}>
                  {f.type.startsWith("image/") ? (
                    <img src={previews[i]} alt={`Prepaid label ${i + 1}`} />
                  ) : (
                    <iframe title={f.name} src={previews[i]} />
                  )}
                  <span>{f.name}</span>
                  <ShippingLabelEditor file={f} original={originalFiles[i] || f} onChange={(cropped) => {
                    if (!validLabel(cropped)) {setError("The cropped label must be a PDF, PNG, or JPG up to 10 MB.");return;}
                    setFiles((current) => current.map((file,index) => index===i ? cropped : file));
                    paths.current=[];key.current=crypto.randomUUID();setError("");
                  }} />
                </div>
              ))}
            </div>
            <p className="muted">
              Purchase the label through your selling platform before uploading.
              Labels are stored privately.
            </p>
          </>
        )}
        {step === 4 && (
          <>
            <Field label="Marketplace">
              <select value={shippingMarketplaces.includes(marketplace) ? marketplace : "Other"} onChange={e=>setMarketplace(e.target.value==="Other"?"":e.target.value)}>
                {shippingMarketplaces.map(name=><option key={name}>{name}</option>)}
                <option value="Other">Other platform</option>
              </select>
              {!shippingMarketplaces.includes(marketplace) && <input aria-label="Other selling platform" value={marketplace} onChange={e=>setMarketplace(e.target.value)} placeholder="Enter selling platform" required maxLength={100} />}
            </Field>
            <Field label="Marketplace order ID (optional)">
              <input
                value={orderId}
                maxLength={200}
                onChange={(e) => setOrderId(e.target.value)}
              />
            </Field>
            <Field label="Seller notes (optional)">
              <textarea
                value={notes}
                maxLength={2000}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Field>
          </>
        )}
        {step === 5 && (
          <>
            <ul className="shipping-review-checklist"><li><Check size={15}/> Products and quantities selected</li><li><Check size={15}/> {files.length} label file(s) ready</li><li><Check size={15}/> Marketplace: {marketplace}</li><li><Check size={15}/> {uncredited?'Uncredited permission enabled; credits stay unchanged':'Credit availability checked again on submission'}</li></ul>
            <div className="review-list">
              <span>
                Product<strong>{selectedName}</strong>
              </span>
              <span>
                Quantity<strong>{quantity}</strong>
              </span>
              <span>
                Credits required<strong>{uncredited ? "0 · uncredited items" : quantity+bundleItems.reduce((sum,item)=>sum+item.quantity,0)}</strong>
              </span>
              {!uncredited && <span>
                Remaining credits for the first item
                <strong>{available - quantity}</strong>
              </span>}
              {bundleItems.map(item=><span key={item.key}>{bundleChoices.find(c=>c.id===item.vid)?.name}<strong>Quantity: {item.quantity}</strong></span>)}
              <span>
                Marketplace<strong>{marketplace}</strong>
              </span>
              <span>
                Labels<strong>{files.map((f) => f.name).join(", ")}</strong>
              </span>
            </div>
            <div className="info">
              {uncredited ? "This uncredited request follows the normal fulfillment process. Credits and outstanding balances stay unchanged." : <>Submitting reserves {quantity+bundleItems.reduce((sum,item)=>sum+item.quantity,0)} credits immediately. Credits are consumed when your administrator accepts fulfillment.</>}
            </div>
          </>
        )}
        {!!uploadStates.length&&<div className="shipping-upload-progress" aria-live="polite">{files.map((file,index)=><p key={index}>{file.name}: <strong>{({ready:'Waiting',uploading:'Uploading...',uploaded:'Uploaded',failed:'Failed - retry sends only missing files'})[uploadStates[index]||'ready']}</strong></p>)}</div>}
        {error && (
          <p ref={errorRef} className="form-error" role="alert" tabIndex={-1}>
            {error}
          </p>
        )}
        <p className="field-help" role="status">{draftWarning|| (draftSavedAt?`Shipping draft saved on this device at ${draftSavedAt}. Drafts expire after 14 days.`:'Your unfinished submission and selected labels can be saved on this device.')}</p>
        <div className="form-actions">
          <button type="button" className="secondary" disabled={saving||labelLinkBusy||!dirty} onClick={()=>{void writeDraft(draftKey,latestDraft.current).then(()=>setDraftSavedAt(new Date().toLocaleTimeString())).catch(()=>setDraftWarning('The shipping draft could not be saved on this device.'));}}>Save shipping draft</button>
          {step === 1 && (<button type="button" className="secondary add-bundle-item" disabled={saving||labelLinkBusy||bundleItems.length>=19} onClick={()=>{setBundleItems(current=>[...current,{key:crypto.randomUUID(),vid:"",quantity:1,search:""}]);key.current=crypto.randomUUID();setStep(1);}}><Plus size={16}/> Add another item</button>)}
          {step > 1 && (
            <button
              className="secondary"
              disabled={saving || labelLinkBusy}
              onClick={() => setStep(step - 1)}
            >
              Back
            </button>
          )}
          {step < 5 ? (
            <button className="primary" disabled={labelLinkBusy} onClick={next}>
              Continue <ArrowRight size={16} />
            </button>
          ) : (
            <button
              className="primary"
              disabled={saving || labelLinkBusy || !online}
              onClick={() => void submit()}
            >
              {saving ? "Submitting…" : "Submit fulfillment request"}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
function Auth({
  onError,
  error,
}: {
  onError: (s: string) => void;
  error: string;
}) {
  const [email, setEmail] = useState("");
  const [reset, setReset] = useState(false),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    onError("");
    const f = new FormData(e.currentTarget);
    try {
      if(!reset)authPersistence.choose(true);
      const result = reset
        ? await db!.auth.resetPasswordForEmail(f.get("email") as string, {
            redirectTo: location.origin + location.pathname,
          })
        : await db!.auth.signInWithPassword({
            email: f.get("email") as string,
            password: f.get("password") as string,
          });
      if (result.error) throw result.error;
      if (reset) setSent(true);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-wrap">
      <div className="auth-story">
        <span className="brand light">
          <Brand />
        </span>
        <h1>
          Your business.
          <br />
          Our backing.
        </h1>
        <p>
          A private marketplace. A reliable fulfillment partner.
          <br />
          Everything you need for what’s next.
        </p>
        <span className="auth-seal">
          <ShieldCheck size={18} />
          Private, by invitation.
        </span>
      </div>
      <section className="auth-card">
        <span className="eyebrow">WELCOME TO YOUR WORKSPACE</span>
        <h2>{reset ? "Reset your password" : "Good to have you back."}</h2>
        <p className="muted">
          {reset
            ? "We’ll email you a secure password reset link."
            : "Sign in to find your next bestseller."}
        </p>
        {!reset && <AccountSwitcher signInPage onSignInAgain={(email) => { setEmail(email); requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[name="password"]')?.focus()); }} />}
        <form onSubmit={submit}>
          <Field label="Email address">
            <input name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          {!reset && (
            <Field label="Password">
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
          )}
          {!reset && <p className="muted">You stay signed in on this device until you sign out or remove the saved account.</p>}
          <button className="primary full" disabled={busy}>
            {busy ? "Please wait…" : reset ? "Send reset link" : "Sign in"}
            <ArrowRight size={16} />
          </button>
        </form>
        <button
          className="text-button"
          onClick={() => {
            setReset(!reset);
            setSent(false);
          }}
        >
          {reset ? "Back to sign in" : "Forgot your password?"}
        </button>
        {sent && (
          <div className="info">
            If this account exists, a reset email is on its way.
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="auth-footer">
          <ShieldCheck size={16} />
          <p>
            GPOP Fulfillment is invite-only. Contact your administrator for
            access.
          </p>
        </div>
      </section>
    </div>
  );
}
