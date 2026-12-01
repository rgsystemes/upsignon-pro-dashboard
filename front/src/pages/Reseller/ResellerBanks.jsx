import React from 'react';
import { EditableCell } from '../../helpers/EditableCell';
import { baseFrontUrl } from '../../helpers/env';
import { bankUrlFetch } from '../../helpers/urlFetch';
import { i18n } from '../../i18n/i18n';
import { isRestrictedSuperadmin } from '../../helpers/isRestrictedSuperadmin';
import { Search } from '../../components/Search';
import { SearchByFields } from '../../helpers/SearchByFields';
import { toast } from 'react-toastify';

// Props : setIsLoading, banks, fetchBanks, isSuperadmin
class ResellerBanks extends React.Component {
  state = {
    bankToDeleteId: null,
    search: '',
  };
  newBankNameInputRef = null;
  newAdminEmailInputRef = null;

  handleSearch = (value) => {
    this.setState({ search: value });
  };

  insertBank = async () => {
    try {
      this.props.setIsLoading(true);
      const newBankName = this.newBankNameInputRef.value;
      const newAdminEmail = this.newAdminEmailInputRef.value?.trim();
      const emailRegex =
        /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
      if (!newBankName || newBankName.length < 2 || newBankName.length > 50) {
        this.newBankNameInputRef.style.borderColor = 'red';
        toast.error(i18n.t('sasettings_new_bank_form_bank_name_too_long_or_short'));
        return;
      } else {
        this.newBankNameInputRef.style.borderColor = null;
      }
      if (newAdminEmail && !newAdminEmail.toLowerCase().match(emailRegex)) {
        this.newAdminEmailInputRef.style.borderColor = 'red';
        toast.error(i18n.t('sasettings_new_bank_form_admin_email_invalid'));
        return;
      } else {
        this.newAdminEmailInputRef.style.borderColor = null;
      }
      await bankUrlFetch('/api/insert-bank', 'POST', {
        name: newBankName,
        adminEmail: newAdminEmail,
      });
      await this.props.fetchBanks();
      this.newBankNameInputRef.value = null;
      this.newAdminEmailInputRef.value = null;
    } catch (e) {
      console.error(e);
    } finally {
      this.props.setIsLoading(false);
    }
  };
  updateBankName = async (bankId, newName) => {
    try {
      this.props.setIsLoading(true);
      await bankUrlFetch('/api/update-bank', 'POST', {
        name: newName,
        id: bankId,
      });
      await this.props.fetchBanks();
    } catch (e) {
      console.error(e);
    } finally {
      this.props.setIsLoading(false);
    }
  };
  deleteBank = async (id) => {
    try {
      this.props.setIsLoading(true);
      await bankUrlFetch(`/api/delete-bank/${id}`, 'POST', null);
      await this.props.fetchBanks();
    } catch (e) {
      console.error(e);
    } finally {
      this.props.setIsLoading(false);
    }
  };
  deactivateBank = async (id) => {
    try {
      this.props.setIsLoading(true);
      await bankUrlFetch(`/api/deactivate-bank/${id}`, 'POST', null);
      await this.props.fetchBanks();
    } catch (e) {
      console.error(e);
    } finally {
      this.props.setIsLoading(false);
    }
  };
  reactivateBank = async (id) => {
    try {
      this.props.setIsLoading(true);
      await bankUrlFetch(`/api/reactivate-bank/${id}`, 'POST', null);
      await this.props.fetchBanks();
    } catch (e) {
      console.error(e);
    } finally {
      this.props.setIsLoading(false);
    }
  };

  resendBankSetupEmail = async (bankId) => {
    try {
      this.props.setIsLoading(true);
      await bankUrlFetch('/api/resend-bank-setup-email', 'POST', { bankId });
      toast.success(i18n.t('setup_link_resend_success'));
    } catch (e) {
      console.error(e);
    } finally {
      this.props.setIsLoading(false);
    }
  };

  render() {
    const banks = this.props.banks ?? [];
    const search = (this.state.search ?? '').trim().toLowerCase();
    const filteredBanks = SearchByFields(banks, search, ['id', 'name']);
    const bankToDelete = banks.find((g) => g.id === this.state.bankToDeleteId);
    if (bankToDelete) {
      return (
        <div>
          <h2>{i18n.t('sasettings_banks')}</h2>
          <div
            className={`delete-confirmation-container ${isRestrictedSuperadmin ? 'disabledUI' : ''}`}
          >
            <h3>{i18n.t('sasettings_bank_delete_warning')}</h3>
            <div style={{ marginBottom: 10 }}>
              {i18n.t('sasetting_confirm_bank_delete', {
                name: bankToDelete.name,
              })}
            </div>
            <input ref={(r) => (this.deleteBankInputRef = r)} />
            <div className="button-group">
              <div
                className="danger-button"
                onClick={() => {
                  if (this.deleteBankInputRef.value === bankToDelete.name) {
                    this.deleteBank(bankToDelete.id);
                  } else {
                    this.deleteBankInputRef.style.borderColor = 'red';
                  }
                }}
              >
                {i18n.t('validate')}
              </div>
              <div className="button" onClick={() => this.setState({ bankToDeleteId: null })}>
                {i18n.t('cancel')}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div>
        <h2>{i18n.t('sasettings_banks')}</h2>
        <p>{i18n.t('sasettings_banks_explanation')}</p>
        <div className={`newBankForm ${isRestrictedSuperadmin ? 'disabledUI' : ''}`}>
          <div className="newBankFormTitle">{i18n.t('sasettings_new_bank_form_title')}</div>
          <div className="newBankInputContainer">
            <label htmlFor="bankNameInput">{i18n.t('sasettings_new_bank_form_bank_name')}*</label>
            <input
              id="bankNameInput"
              ref={(r) => {
                this.newBankNameInputRef = r;
              }}
              placeholder={i18n.t('sasettings_new_bank_form_bank_name')}
            />
          </div>
          <div
            className="newBankInputContainer"
            style={this.state.selectedResellerIdForNewBank ? { display: 'none' } : null}
          >
            <div>
              <label htmlFor="adminEmailInput">
                {i18n.t('sasettings_new_bank_form_admin_email_label')}
              </label>
              <input
                id="adminEmailInput"
                ref={(r) => {
                  this.newAdminEmailInputRef = r;
                }}
                placeholder={i18n.t('sasettings_new_bank_form_admin_email')}
              />
            </div>
          </div>
          <div className="action" onClick={this.insertBank}>
            {i18n.t('add')}
          </div>
        </div>
        <Search
          placeholder={i18n.t('search_placeholder')}
          onChange={this.handleSearch}
          value={this.state.search || ''}
          tooltip={i18n.t('search_tooltip')}
        />
        <table>
          <thead>
            <tr>
              <th></th>
              <th>{i18n.t('sasettings_bank_id')}</th>
              <th
                className="sortable-header"
                style={{ minWidth: 100 }}
                title={i18n.t('sasettings_click_to_sort')}
              >
                {i18n.t('sasettings_bank_name')}
              </th>
              <th>{i18n.t('sasettings_nb_users')}</th>
              <th>{i18n.t('sasettings_bank_created_at')}</th>
              <th>{i18n.t('sasettings_bank_deactivated_status')}</th>
              <th>{i18n.t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredBanks.length > 0 ? (
              filteredBanks.map((bank) => {
                return (
                  <tr key={bank.id}>
                    <td>
                      <span
                        className="action"
                        onClick={() => {
                          window.location.href = baseFrontUrl + '/' + bank.id + '/';
                        }}
                      >
                        {i18n.t('sasettings_bank_open')}
                      </span>
                    </td>
                    <td>{bank.id}</td>
                    <EditableCell
                      value={bank.name}
                      onChange={(newVal) => {
                        if (!newVal) return;
                        this.updateBankName(bank.id, newVal);
                      }}
                    />
                    <td className={bank.nb_users > bank.nb_licences ? 'user-count-warning' : ''}>
                      {bank.nb_users}
                    </td>
                    <td>{new Date(bank.created_at).toLocaleDateString()}</td>
                    <td>
                      {bank.deactivated && (
                        <span className="expired-text">
                          {i18n.t('sasettings_bank_deactivated_status')}
                        </span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="action"
                        onClick={() => this.resendBankSetupEmail(bank.id)}
                      >
                        {i18n.t('setup_link_resend_email_button')}
                      </button>
                      {!isRestrictedSuperadmin && (
                        <div
                          className="action"
                          onClick={() =>
                            bank.deactivated
                              ? this.reactivateBank(bank.id)
                              : this.deactivateBank(bank.id)
                          }
                        >
                          {i18n.t(
                            bank.deactivated
                              ? 'sasettings_bank_reactivate'
                              : 'sasettings_bank_deactivate',
                          )}
                        </div>
                      )}
                      {this.props.isSuperadmin && !isRestrictedSuperadmin && (
                        <div
                          className={`action ${isRestrictedSuperadmin ? 'disabledUI' : ''}`}
                          onClick={() => this.setState({ bankToDeleteId: bank.id })}
                        >
                          {i18n.t('delete')}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: '#888' }}>
                  {i18n.t('no_banks_found') || 'Aucune banque trouvée'}
                </td>
              </tr>
            )}
            <tr className="total-row">
              <td>{i18n.t('total')}</td>
              <td></td>
              <td></td>
              <td>{filteredBanks.reduce((r, b) => r + parseInt(b.nb_users), 0)}</td>
              <td></td>
              <td></td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }
}

export { ResellerBanks };
