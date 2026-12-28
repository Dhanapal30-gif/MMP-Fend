import React, { useState, useEffect } from 'react';
import PoTextFiled from "../../components/PoStatus/PoTextFiled";
import { fetchPoStatusData, PoSummaryStatusData } from '../../components/PoStatus/PoAction.js';
import "../../components/Com_Component/COM_Css.css";
import PoTableReSummary from "../../components/PoStatus/PoTableReSummary";
import PoTable from "../../components/PoStatus/PoTable";
import { FaFileExcel } from "react-icons/fa";
import CustomDialog from "../../components/Com_Component/CustomDialog";
import { donwloadSummaryinReceving, downloadPoSummaryReportFilter, downloadReceivingReportFilter, fetchPoStatusSummary, savePoStataus } from '../../Services/Services_09.js';


const PoStatus = () => {
    const [formData, setFormData] = useState({
        year: "",
        status: "",
        ponumber: "",
        partcode: "",
        partdescription: ""
    });

    const [formPoStatus, setFormPoStataus] = useState({
        Poid: "", ponumber: "", postatus: "",
    })

    const [poData, setPoData] = useState([]);
    const [triggerFetch, setTriggerFetch] = useState(false);

    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const [totalRows, setTotalRows] = useState(0);
    const [totalPosummaryRows, setTotalPosummaryRows] = useState(0);
    const [loading, setLoading] = useState(false);
    const [selectedRows, setSelectedRows] = useState([]);
    const [searchText, setSearchText] = useState("");
    const [searchRecText, setSearchRecText] = useState("");
    const [poStatusData, setPoStatusData] = useState([]);
    const [showSuccessPopup, setShowSuccessPopup] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [showErrorPopup, setShowErrorPopup] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [formPo, setformPo] = useState("");
    const [poSummaryStatusData, setPoSummaryStatusData] = useState([]);
    const isAnyFilterSelected = !!(formData.year || formData.status || formData.ponumber || formData.partcode);

    const handleChange = (name, value) => {
        const newData = {
            ...formData,
            [name]: value
        };
        setFormData(newData);
    };

    const handlePoChange = (id, field, value) => {
        // setPoData((prev) =>
        //     prev.map((item) =>
        //         item.Poid === id
        //             ? { ...item, [field]: value }
        //             : item
        //     )
        // );
        setPoSummaryStatusData((prev) =>
            prev.map((item) =>
                item.poid === id
                    ? { ...item, [field]: value }
                    : item
            )
        );
    };
    const [formErrors, setFormErrors] = useState({});

    const valiDate = () => {
        const errors = {};
        let isValid = true;


        selectedRows.forEach((id) => {
            const poid = Number(id.split("_")[0]); // extract numeric Poid
            const item = filteredData.find((d) => d.Poid === poid);
            if (item && (!item.postatus || item.postatus === "")) {
                errors[`postatus${item.Poid}`] = "Enter postatus";
                isValid = false;
            } else if (!item) {
                console.log("Row not found for Poid:", poid);
            }
        });


        setFormErrors(errors);
        return isValid;
    };
    const [poDropdownOptions, setPoDropdownOptions] = useState({
        ponumberOptions: [],
        partcodeOptions: [],
        partDescriptionOptions: [],
    });


    const loadPoStatusData = () => {
        if (searchText) return;
        const { year, status, ponumber, partcode } = formData;

        if (year || status || ponumber || partcode) {
            setLoading(true);
            fetchPoStatusData((data) => {
                const responseData = data?.content || [];

                setPoData(
                    responseData.map((item, index) => ({
                        ...item,
                        id: `${item.Poid}_${index}`,
                    }))
                );

                setTotalRows(data?.totalElements || 0);
                setPerPage(data?.size || 10);

                // const ponumberOptions = [...new Set(responseData.map((item) => item.ponumber))]
                //     .filter(Boolean)
                //     .map((val) => ({ label: val, value: val }));

                // const partcodeOptions = [...new Set(responseData.map((item) => item.partcode))]
                //     .filter(Boolean)
                //     .map((val) => ({ label: val, value: val }));

                // const partDescriptionOptions = [...new Set(responseData.map((item) => item.partdescription))]
                //     .filter(Boolean)
                //     .map((val) => ({ label: val, value: val }));

                // setPoDropdownOptions({
                //     ponumberOptions,
                //     partcodeOptions,
                //     partDescriptionOptions
                // });

                setLoading(false);
            }, year, status, ponumber, partcode, page - 1, perPage);
        }
    };

    // const loadPoSummaryStatusData = () => {
    //     if (searchText) return;
    //     const { year, status, ponumber, partcode } = formData;

    //     if (year || status || ponumber || partcode) {
    //         setLoading(true);
    //         PoSummaryStatusData((data) => {
    //             const responseData = data?.content || [];

    //             setPoSummaryStatusData(
    //                 responseData.map((item, index) => ({
    //                     ...item,
    //                     id: `${item.poid}_${index}`,
    //                 }))
    //             );

    //             setTotalPosummaryRows(data?.totalElements || 0);
    //             setPerPage(data?.size || 10);

    //             const ponumberOptions = [...new Set(responseData.map((item) => item.ponumber))]
    //                 .filter(Boolean)
    //                 .map((val) => ({ label: val, value: val }));

    //             const partcodeOptions = [...new Set(responseData.map((item) => item.partcode))]
    //                 .filter(Boolean)
    //                 .map((val) => ({ label: val, value: val }));

    //             const partDescriptionOptions = [...new Set(responseData.map((item) => item.partdescription))]
    //                 .filter(Boolean)
    //                 .map((val) => ({ label: val, value: val }));

    //             setPoDropdownOptions({
    //                 ponumberOptions,
    //                 partcodeOptions,
    //                 partDescriptionOptions
    //             });

    //             setLoading(false);
    //         }, year, status, ponumber, partcode, page - 1, perPage);
    //     }
    // };

    // Helper: dedupe by normalized value (trim + case-insensitive), keep first original label
const getUniqueOptions = (items, field) => {
    const map = new Map();
    items.forEach((item) => {
        const raw = item[field];
        if (!raw) return;
        const value = raw.toString().trim();
        const key = value.toLowerCase(); // normalize for comparison
        if (!map.has(key)) {
            map.set(key, { label: value, value: value });
        }
    });
    return [...map.values()];
};


//     const loadDropdownOptions = () => {
//     const { year, status, ponumber, partcode } = formData;
//     if (!(year || status || ponumber || partcode)) return;

//     PoSummaryStatusData((data) => {
//         const responseData = data?.content || [];

//         const ponumberOptions = getUniqueOptions(responseData, "ponumber");
//         const partcodeOptions = getUniqueOptions(responseData, "partcode");
//         const partDescriptionOptions = getUniqueOptions(responseData, "partdescription");

//         setPoDropdownOptions({
//             ponumberOptions,
//             partcodeOptions,
//             partDescriptionOptions
//         });
//     }, year, status, ponumber, partcode, 0, 100000);
// };

const loadDropdownOptions = () => {
    const { year, status } = formData; // 👈 don't pass ponumber/partcode as filters for their own options

    PoSummaryStatusData((data) => {
        const responseData = data?.content || [];
        setPoDropdownOptions({
            ponumberOptions: getUniqueOptions(responseData, "ponumber"),
            partcodeOptions: getUniqueOptions(responseData, "partcode"),
            partDescriptionOptions: getUniqueOptions(responseData, "partdescription")
        });
    }, year, status, "", "", 0, 100000); // always fetch the full list, only year/status narrow it
};

useEffect(() => {
    loadDropdownOptions();
}, [formData.year, formData.status]); // only re-fetch when year/status change, not ponumber/partcode
// Table data stays paginated as before, but no longer builds dropdown options.
const loadPoSummaryStatusData = () => {
    if (searchText) return;
    const { year, status, ponumber, partcode } = formData;

    if (year || status || ponumber || partcode) {
        setLoading(true);
        PoSummaryStatusData((data) => {
            const responseData = data?.content || [];

            setPoSummaryStatusData(
                responseData.map((item, index) => ({
                    ...item,
                    id: `${item.poid}_${index}`,
                }))
            );

            setTotalPosummaryRows(data?.totalElements || 0);
            setPerPage(data?.size || 10);
            setLoading(false);
        }, year, status, ponumber, partcode, page - 1, perPage);
    }
};


    useEffect(() => {

        loadPoStatusData(); // ✅ Call here
        loadPoSummaryStatusData();
    }, [formData, page, perPage]);

    const filteredData = poData.filter((item) =>
        Object.values(item).some(
            (val) => val && val.toString().toLowerCase().includes(searchText.toLowerCase())
        )
    );

    const filteredPoSummaryData = poSummaryStatusData.filter((item) =>
        Object.values(item).some(
            (val) => val && val.toString().toLowerCase().includes(searchText.toLowerCase())
        )
    );
    const filteredRecData = poData.filter((item) =>
        Object.values(item).some(
            (val) => val && val.toString().toLowerCase().includes(searchRecText.toLowerCase())
        )
    );


    useEffect(() => {
        if (searchText) {
            setPage(1);
        }
    }, [searchText]);

    useEffect(() => {
        setPage(1);
        setTriggerFetch(p => !p);
    }, [formData, searchText]);

useEffect(() => {
    loadDropdownOptions();
}, [formData.year, formData.status, formData.ponumber, formData.partcode]);
    // useEffect(() => {
    //     console.log("PO Dropdown Options:", poData);
    // }, [poData]);
    // console.log("selectedRows", selectedRows);

    const handleSubmit = async () => {
        if (!valiDate()) return;

        if (selectedRows.length === 0) {
            setErrorMessage("Select at least one row");
            setShowErrorPopup(true);
            return;
        }

        const selectedPoStatusData = poSummaryStatusData
            .filter(row => selectedRows.includes(row.id));

        if (selectedPoStatusData.length === 0) {
            setErrorMessage("No matching rows found");
            setShowErrorPopup(true);
            return;
        }

        try {
            for (const row of selectedPoStatusData) {
                const { id, ...cleanRow } = row; // ✅ remove id
                await savePoStataus(row.poid, cleanRow);
            }

            setSuccessMessage("PoStatus  Updated  successfully!");
            setShowSuccessPopup(true);
            setSelectedRows([]);
            loadPoStatusData(); // ✅ Call here
            loadPoSummaryStatusData();

        } catch (error) {
            console.error(error);
            setErrorMessage("Failed to submit data.");
            setShowErrorPopup(true);
        }
    };
    const formClear = () => {
        setSelectedRows([]);
        setFormErrors({});
       
    }

    // const formCancel = ()=>{
    //      setFormData({
    //         year: "",
    //     status: "",
    //     ponumber: "",
    //     partcode: "",
    //     partdescription: ""
    //     })
    //     setPoData([]);
    //     setPoSummaryStatusData([])
    // }

    const formCancel = () => {
    setFormData({
        year: "", status: "", ponumber: "", partcode: "", partdescription: ""
    });
    setPoData([]);
    setPoSummaryStatusData([]);
    setPoDropdownOptions({          // 👈 add this
        ponumberOptions: [],
        partcodeOptions: [],
        partDescriptionOptions: []
    });
};


    const exportToExcel = () => {
    setLoading(true);

    const payload = {
        ...formData,
        search: searchText?.trim() || null
    };

    downloadPoSummaryReportFilter(payload, {
        responseType: "blob" // ✅ MUST here
    })
    .then(response => {
        const url = window.URL.createObjectURL(
            new Blob([response.data], {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            })
        );

        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", "PoStatusSummary.xlsx");
        document.body.appendChild(link);
        link.click();
        link.remove();
    })
    .catch(error => {
        console.error("Download failed:", error);
    })
    .finally(() => {
        setLoading(false);
    });
};

const recevingExportToExcel = () => {
    setLoading(true);

    const payload = {
        ...formData,
        search: searchText?.trim() || null
    };

    donwloadSummaryinReceving(payload, {
        responseType: "blob" // ✅ MUST here
    })
    .then(response => {
        const url = window.URL.createObjectURL(
            new Blob([response.data], {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            })
        );

        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", "PoStatusSummary.xlsx");
        document.body.appendChild(link);
        link.click();
        link.remove();
    })
    .catch(error => {
        console.error("Download failed:", error);
    })
    .finally(() => {
        setLoading(false);
    });
};
    return (
        <div className='ComCssContainer'>
            <div className='ComCssInput'>
                <div className='ComCssFiledName'>
                    <p>PO Status</p>
                </div>

                <PoTextFiled
                    formData={formData}
                    handleChange={handleChange}
                    poDropdownOptions={poDropdownOptions}

                />
            </div>
            {isAnyFilterSelected && (
            <div className='ComCssTable'>

                <h5 className='ComCssTableName'>Po Summary</h5>
                <div className="d-flex justify-content-between align-items-center mb-3" style={{ marginTop: '9px' }}>
                    {!searchText ? (
                        <button className="btn btn-success" onClick={() => exportToExcel(searchText)} >
                            <FaFileExcel /> Export
                        </button>
                    ) : <div />}
                    <div style={{ position: "relative", display: "inline-block", width: "200px" }}>
                        <input type="text" className="form-control" style={{ height: "30px", paddingRight: "30px" }} placeholder="Search..." value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                        />
                        {searchText && (
                            <span
                                onClick={() => setSearchText("")}
                                style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", cursor: "pointer", color: "#aaa", fontWeight: "bold" }} >
                                ✖
                            </span>
                        )}

                    </div>

                </div>
                <PoTable
                    data={searchText ? filteredPoSummaryData : poSummaryStatusData}  // ✅ filter only if search
                    page={page}
                    perPage={perPage}
                    totalRows={totalPosummaryRows}
                    loading={loading}
                    setPage={setPage}
                    setPerPage={setPerPage}
                    selectedRows={selectedRows}
                    setSelectedRows={setSelectedRows}
                    handlePoChange={handlePoChange}
                    formErrors={formErrors}
                />
                <div className="ComCssButton9">
                    
                    {poData.length > 0 && (
                        <button style={{ backgroundColor: 'green' }} onClick={handleSubmit}>
                            Submit
                        </button>

                    )}
                    <button className='ComCssClearButton' onClick={formClear}>Clear</button>
                    <button className='ComCssClearButton' onClick={formCancel}>Cancel</button>
                    
                </div>
            </div>
            )}

{isAnyFilterSelected && (
            <div className='ComCssTable'>

                <h5 className='ComCssTableName'>Receiving Summary</h5>
                <div className="d-flex justify-content-between align-items-center mb-3" style={{ marginTop: '9px' }}>
                    {!searchRecText ? (
                        <button className="btn btn-success" onClick={() => recevingExportToExcel(searchRecText)} >
                            <FaFileExcel /> Export
                        </button>
                    ) : <div />}
                    <div style={{ position: "relative", display: "inline-block", width: "200px" }}>
                        <input type="text" className="form-control" style={{ height: "30px", paddingRight: "30px" }} placeholder="Search..." value={searchRecText}
                            onChange={(e) => setSearchRecText(e.target.value)}
                        />
                        {searchRecText && (
                            <span
                                onClick={() => setSearchRecText("")}
                                style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", cursor: "pointer", color: "#aaa", fontWeight: "bold" }} >
                                ✖
                            </span>
                        )}
                    </div>
                </div>
                <PoTableReSummary
                    data={filteredRecData}
                    page={page}
                    perPage={perPage}
                    totalRows={searchRecText ? filteredRecData.length : totalRows}
                    loading={loading}
                    setPage={setPage}
                    setPerPage={setPerPage}
                // selectedRows={selectedRows}
                // setSelectedRows={poData}
                />

            </div>
            )}
            {!isAnyFilterSelected && (
    <p style={{ textAlign: 'center', marginTop: '20px', color: '#888' }}>
        Please select a filter (Year, Status, PO Number, or Part Code) to view data.
    </p>
)}
            <CustomDialog
                open={showSuccessPopup}
                onClose={() => setShowSuccessPopup(false)}
                title="Success"
                message={successMessage}
                severity="success"
                color="primary"
            />
            <CustomDialog
                open={showErrorPopup}
                onClose={() => setShowErrorPopup(false)}
                title="Error"
                message={errorMessage}
                severity="error"
                color="secondary"
            />
        </div>
    );
};

export default PoStatus;
