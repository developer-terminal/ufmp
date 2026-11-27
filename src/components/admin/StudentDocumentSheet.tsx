import type {
  DemandLetterData,
  NdcDocumentData,
  StudentDocumentType,
} from '@/utils/studentDocumentPrint'

function orBlank(value: string, fallback = '—') {
  const trimmed = value.trim()
  return trimmed || fallback
}

export function StudentDocumentSheet({
  type,
  ndc,
  demand,
}: {
  type: StudentDocumentType
  ndc: NdcDocumentData
  demand: DemandLetterData
}) {
  const logoSrc = '/docs/rus-logo.png'
  const signatorySrc = '/docs/rus-signatory.png'

  if (type === 'ndc') {
    return (
      <div className="ufmp-doc-page">
        <div className="ufmp-header">
          <img src={logoSrc} alt="Rus Education" className="ufmp-header-logo" />
          <div className="ufmp-header-meta">
            <div className="ufmp-header-brand">RUS EDUCATION</div>
            <div>Tel: 011-23730694, 011-23318883</div>
            <div>Website: www.ruseducation.in</div>
            <div>Email: del@ruseducation.in</div>
            <div>CIN No.: U80301DL2013PTC250602</div>
          </div>
        </div>

        <div className="ufmp-ref-row">
          <span>{orBlank(ndc.refNo)}</span>
          <span>Date: {orBlank(ndc.date)}</span>
        </div>

        <div className="ufmp-ndc-title">NO DUE CERTIFICATE</div>

        <table className="ufmp-ndc-table">
          <tbody>
            <tr>
              <td>Student Name:</td>
              <td>{orBlank(ndc.studentName).toUpperCase()}</td>
            </tr>
            <tr>
              <td>Passport Number:</td>
              <td>{orBlank(ndc.passportNumber).toUpperCase()}</td>
            </tr>
            <tr>
              <td>Date Of Birth:</td>
              <td>{orBlank(ndc.dob)}</td>
            </tr>
            <tr>
              <td>University:</td>
              <td>{orBlank(ndc.university)}</td>
            </tr>
            <tr>
              <td>Academic Year:</td>
              <td>{orBlank(ndc.academicYear)}</td>
            </tr>
          </tbody>
        </table>

        <p className="ufmp-ndc-body">
          As per information received from the university that above mentioned student have no due for the academic year mentioned above
        </p>

        <div className="ufmp-signatory-wrap">
          <img src={signatorySrc} alt="Authorized Signatory - Rus Education India Pvt. Ltd." className="ufmp-signatory-img" />
        </div>
      </div>
    )
  }

  return (
    <div className="ufmp-doc-page">
      <div className="ufmp-doc-frame">
        <div className="ufmp-header">
          <img src={logoSrc} alt="Rus Education" className="ufmp-header-logo" />
          <div className="ufmp-header-meta">
            <div><strong>Tel:</strong> 011-23370098, 1800-833-3338</div>
            <div><strong>Website:</strong> www.ruseducation.in</div>
            <div><strong>Email:</strong> del@ruseducation.in</div>
            <div><strong>CIN NO.</strong> U80301DL2013PTC250602</div>
            <div><strong>GST NO.</strong> 07AAGCR3408Q1ZY</div>
          </div>
        </div>

        <div className="ufmp-ref-row" style={{ marginTop: 14 }}>
          <span>{orBlank(demand.refNo)}</span>
          <span>Date: {orBlank(demand.date)}</span>
        </div>

        <div className="ufmp-demand-title">TO WHOMSOEVER IT MAY CONCERN</div>

        <p className="ufmp-demand-p">
          This is to certify that <strong>{orBlank(demand.studentName).toUpperCase()}</strong> , D.O.B :{' '}
          <strong>{orBlank(demand.dob)}</strong> , got admission in a {orBlank(demand.courseDuration, '6 years')} course of{' '}
          {orBlank(demand.courseName, 'MD Physician (MBBS)')} in <strong>{orBlank(demand.university)}</strong> by{' '}
          {orBlank(demand.partnerName)} by Rus Education India Pvt. Ltd.
        </p>

        <p className="ufmp-demand-p">
          Further, this is to inform that {orBlank(demand.partnerName)} is authorized for the collection and payment of the entire course fee as per the signed agreement. In this regards, Student needs to deposit the sum in the following bank account:
        </p>

        <table className="ufmp-bank-table">
          <tbody>
            <tr>
              <td>Account Name:</td>
              <td>{orBlank(demand.accountName)}</td>
            </tr>
            <tr>
              <td>Bank Name:</td>
              <td>{orBlank(demand.bankName)}</td>
            </tr>
            <tr>
              <td>Branch:</td>
              <td>{orBlank(demand.branch)}</td>
            </tr>
            <tr>
              <td>Bank A/C No:</td>
              <td>{orBlank(demand.accountNo)}</td>
            </tr>
            <tr>
              <td>IFSC Code:</td>
              <td>{orBlank(demand.ifscCode)}</td>
            </tr>
          </tbody>
        </table>

        <p className="ufmp-demand-p">
          Furthermore, as per the agreement the total cost of study for the academic session(s) below, which includes Tuition fee, Medical Insurance &amp; Service charges, is pending to be paid to {orBlank(demand.partnerName)}:
        </p>

        <table className="ufmp-fee-table">
          <thead>
            <tr>
              <th>Academic Year</th>
              <th>Course Fee (USD)</th>
            </tr>
          </thead>
          <tbody>
            {demand.feeRows.map((row, idx) => (
              <tr key={idx}>
                <td>{orBlank(row.academicYear)}</td>
                <td>{orBlank(row.courseFeeUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="ufmp-demand-p">
          Further this is to confirm that Rus Education India Pvt. Ltd. acts as a pure agent between the supplier of services ({orBlank(demand.partnerName)}) and the recipient (student) and all the services, included in the amounts mentioned above, are being provided by {orBlank(demand.partnerName)}.
        </p>

        <div className="ufmp-signatory-wrap">
          <img src={signatorySrc} alt="Authorized Signatory - Rus Education India Pvt. Ltd." className="ufmp-signatory-img" />
        </div>

        <div className="ufmp-footer">
          <div className="ufmp-footer-address">
            <strong>Rus Education</strong>, No 2, Azad Bhawan Road, 1st Floor, IP Estate, New Delhi - 110002
          </div>
          <div className="ufmp-footer-branches">
            BRANCHES: AHMEDABAD | BANGALORE | BHOPAL | CHHATRAPATI SAMBHAJINAGAR (AURANGABAD) | CHENNAI | DELHI | GUWAHATI | HYDERABAD | INDORE | IMPHAL | KANPUR | KOLKATA | KOTA | LUDHIANA | MUMBAI | PATNA | PUNE | RAIPUR | TRIVANDRUM | VIZAG
          </div>
        </div>
      </div>
    </div>
  )
}
