import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FileSignature, Pencil, UserRound } from "lucide-react";
import DashboardChildPageTemplate from "../../ui/Templates/DashboardChildPageTemplate";
import CostSharingAgreementDetails from "../../Components/costSharing/CostSharingAgreementDetails";
import CostSharingClearanceActions from "../../Components/costSharing/CostSharingClearanceActions";
import CostSharingEligibilityCard from "../../Components/costSharing/CostSharingEligibilityCard";
import CostSharingStatusBadge from "../../Components/costSharing/CostSharingStatusBadge";
import { ErrorState, LoadingState } from "../../ui/common/States";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useToast } from "../../context/ToastContext";
import { useConfirm } from "../../context/ConfirmContext";
import { getAgreement, getEligibility, signAgreement, updateClearance } from "../../api/costSharing";
import { getApiErrorMessage } from "../../utils/apiError";
import { getUserRole } from "../../utils/auth";
import { canManageCostSharing } from "../../utils/costSharing";

/**
 * One agreement: details, signing, clearance, and the registration eligibility the
 * agreement currently produces.
 *
 * Students reach the same page for their own agreement (the API authorises by
 * ownership); they only ever see the signing action, never approval controls.
 */
const CostSharingAgreementDetailsPage = () => {
  const { agreementId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { showConfirm } = useConfirm();

  const [busy, setBusy] = useState(false);
  const role = getUserRole();
  const isManager = canManageCostSharing(role);

  const agreementRequest = useAsyncData(() => getAgreement(agreementId), [agreementId]);
  const agreement = agreementRequest.data;

  const eligibilityRequest = useAsyncData(
    () =>
      agreement
        ? getEligibility(agreement.student_id, {
            academic_year: agreement.academic_year,
            semester: agreement.semester,
          })
        : Promise.resolve(null),
    [agreement?.student_id, agreement?.academic_year, agreement?.semester],
  );

  useEffect(() => {
    // Detach a previous agreement's eligibility when the route param changes.
    if (!agreement) eligibilityRequest.setData?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agreementId]);

  const refreshAll = useCallback(() => {
    agreementRequest.reload();
    eligibilityRequest.reload();
  }, [agreementRequest, eligibilityRequest]);

  const handleSign = () => {
    if (!agreement) return;
    showConfirm({
      title: "Sign this agreement?",
      message: isManager
        ? `Record that ${agreement.student_id} has signed the cost-sharing agreement for ${agreement.academic_year} Semester ${agreement.semester}. The signature is attributed to your account.`
        : `Sign your cost-sharing agreement for ${agreement.academic_year} Semester ${agreement.semester}? This records that you accept the stated obligations.`,
      confirmLabel: "Sign agreement",
      tone: "primary",
      onConfirm: async () => {
        setBusy(true);
        try {
          await signAgreement(agreement.agreement_id);
          showToast("Agreement signed");
          refreshAll();
        } catch (error) {
          showToast(getApiErrorMessage(error, "The agreement could not be signed."), "error");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleClearanceUpdate = async ({ clearance_status, remarks }) => {
    if (!agreement) return;
    setBusy(true);
    try {
      await updateClearance(agreement.agreement_id, { clearance_status, remarks });
      showToast(
        clearance_status === "HOLD"
          ? "Agreement placed on hold"
          : "Clearance approved — student is eligible to register",
      );
      refreshAll();
    } catch (error) {
      showToast(getApiErrorMessage(error, "The clearance status could not be updated."), "error");
    } finally {
      setBusy(false);
    }
  };

  if (agreementRequest.loading) {
    return (
      <DashboardChildPageTemplate title="Cost-sharing agreement" width="max-w-5xl" showBackButton>
        <LoadingState label="Loading agreement…" />
      </DashboardChildPageTemplate>
    );
  }

  if (agreementRequest.error) {
    return (
      <DashboardChildPageTemplate title="Cost-sharing agreement" width="max-w-5xl" showBackButton>
        <ErrorState
          title="Agreement could not be loaded"
          message={getApiErrorMessage(agreementRequest.error)}
          onRetry={agreementRequest.reload}
          action={
            <Link to="../CostSharingAgreements" className="ui-btn ui-btn-secondary ui-btn-sm">
              Back to agreements
            </Link>
          }
        />
      </DashboardChildPageTemplate>
    );
  }

  if (!agreement) {
    return (
      <DashboardChildPageTemplate title="Cost-sharing agreement" width="max-w-5xl" showBackButton>
        <ErrorState title="Agreement not found" message="This agreement does not exist or is not visible to your account." />
      </DashboardChildPageTemplate>
    );
  }

  return (
    <DashboardChildPageTemplate
      title="Cost-sharing agreement"
      description="Signing and clearance for one academic period, plus the registration eligibility it produces."
      width="max-w-5xl"
      showBackButton
    >
      <CostSharingAgreementDetails
        agreement={agreement}
        actions={
          <>
            {isManager && (
              <>
                <Link
                  to={`../CostSharingAgreements/${agreement.agreement_id}/edit`}
                  className="ui-btn ui-btn-secondary ui-btn-sm"
                >
                  <Pencil size={14} aria-hidden="true" /> Edit agreement
                </Link>
                <Link
                  to={`../CostSharingStudents/${agreement.student_id}/summary`}
                  className="ui-btn ui-btn-ghost ui-btn-sm"
                >
                  <UserRound size={14} aria-hidden="true" /> Student summary
                </Link>
              </>
            )}

            {!agreement.agreement_signed && (
              <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={handleSign} disabled={busy}>
                <FileSignature size={14} aria-hidden="true" /> {busy ? "Signing…" : "Sign agreement"}
              </button>
            )}

            {agreement.agreement_signed && !isManager && (
              <span className="ui-badge ui-badge-success">
                Signed — clearance is handled by the registrar
              </span>
            )}
          </>
        }
      />

      {isManager && (
        <section className="ui-card ui-card-pad mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="ui-card-title">Clearance</h2>
            <CostSharingStatusBadge kind="clearance" value={agreement.clearance_status} />
          </div>
          <CostSharingClearanceActions
            agreement={agreement}
            canApprove={isManager}
            submitting={busy}
            onUpdate={handleClearanceUpdate}
          />
        </section>
      )}

      <div className="mt-4">
        <CostSharingEligibilityCard
          eligibility={eligibilityRequest.data}
          period={{ academic_year: agreement.academic_year, semester: agreement.semester }}
          loading={eligibilityRequest.loading}
          error={
            eligibilityRequest.error
              ? getApiErrorMessage(eligibilityRequest.error, "Eligibility could not be checked.")
              : null
          }
          onRetry={eligibilityRequest.reload}
          actions={
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-sm"
              onClick={() => navigate("../CostSharingAgreements")}
            >
              Back to agreements
            </button>
          }
        />
      </div>
    </DashboardChildPageTemplate>
  );
};

export default CostSharingAgreementDetailsPage;
